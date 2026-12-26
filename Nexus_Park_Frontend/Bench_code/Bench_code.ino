#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <LiquidCrystal.h>
#include <ESP32Servo.h>
#include <ArduinoJson.h>

// =========================================================================
// 1. USER CONFIGURATION — UPDATE THESE 4 VALUES BEFORE UPLOADING
// =========================================================================
const char* WIFI_SSID     = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// Run `ipconfig` (Windows) or `ifconfig` (Mac/Linux) on your laptop to get its local IP
const char* PYTHON_SERVER_URL = "http://192.168.1";

// Paste your Firebase Realtime Database URL (NO trailing slash)
const char* FIREBASE_HOST = "https://YOUR_PROJECT_https://firebaseio.com";

// =========================================================================
// 2. HARDWARE PIN DEFINITIONS (Matches Your Circuit Schematic)
// =========================================================================
const int TRIG_PIN      = 5;
const int ECHO_PIN      = 18;  // Connected via 1kΩ / 2kΩ voltage divider
const int SERVO_PIN     = 13;
const int RED_LED_PIN   = 12;
const int GREEN_LED_PIN = 14;
const int BUZZER_PIN    = 27;
const int MANUAL_BTN    = 26;  // INPUT_PULLUP (Active LOW)
const int ESTOP_BTN     = 25;  // INPUT_PULLUP (Active LOW)

// LCD1602 4-Bit Parallel Pins: RS, EN, D4, D5, D6, D7
LiquidCrystal lcd(19, 23, 21, 22, 32, 33);
Servo barrierServo;

// =========================================================================
// 3. PARKING STATE & GATE CONSTANTS
// =========================================================================
const int TOTAL_SLOTS        = 15;
int slotsLeft                = 15;
const float TRIGGER_DIST_CM  = 15.0;  // Car detection threshold (cm)
const int GATE_CLOSED_ANGLE  = 0;
const int GATE_OPEN_ANGLE    = 90;

bool emergencyActive         = false;
unsigned long lastScanTime   = 0;
const unsigned long SCAN_COOLDOWN_MS = 6000; // Prevent double-scanning the same car

// =========================================================================
// SETUP
// =========================================================================
void setup() {
  Serial.begin(115200);

  // Configure I/O Pins
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(RED_LED_PIN, OUTPUT);
  pinMode(GREEN_LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(MANUAL_BTN, INPUT_PULLUP);
  pinMode(ESTOP_BTN, INPUT_PULLUP);

  // Initialize Gate Closed & Red LED On
  barrierServo.attach(SERVO_PIN);
  barrierServo.write(GATE_CLOSED_ANGLE);
  digitalWrite(RED_LED_PIN, HIGH);
  digitalWrite(GREEN_LED_PIN, LOW);

  // Initialize LCD1602
  lcd.begin(16, 2);
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("SMART PARK HUB");
  lcd.setCursor(0, 1);
  lcd.print("Connecting WiFi");

  // Connect to Wi-Fi
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.println("\nWiFi Connected! IP: " + WiFi.localIP().toString());

  // Initialize Firebase Capacity Counters on Boot
  syncCapacityToFirebase();
  showIdleScreen();
}

// =========================================================================
// MAIN LOOP
// =========================================================================
void loop() {
  // 1. Highest Priority: Hardware Emergency Stop (E')
  if (digitalRead(ESTOP_BTN) == LOW) {
    handleEmergencyStop();
    return;
  } else if (emergencyActive) {
    // Reset once E-Stop button is released
    emergencyActive = false;
    noTone(BUZZER_PIN);
    showIdleScreen();
  }

  // 2. Manual Operator Override Button (B)
  if (digitalRead(MANUAL_BTN) == LOW) {
    delay(50); // Debounce
    if (digitalRead(MANUAL_BTN) == LOW) {
      triggerManualEntry();
      return;
    }
  }

  // 3. Ultrasonic Vehicle Approach Check (A)
  float distance = measureDistanceCM();
  if (distance > 1.0 && distance <= TRIGGER_DIST_CM && (millis() - lastScanTime > SCAN_COOLDOWN_MS)) {
    lastScanTime = millis();
    processVehicleArrival();
  }

  delay(120);
}

// =========================================================================
// ULTRASONIC SENSOR MEASUREMENT
// =========================================================================
float measureDistanceCM() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH, 25000); // 25ms timeout
  if (duration == 0) return 999.0;
  return (duration * 0.0343) / 2.0;
}

// =========================================================================
// AI VISION SCAN + GATE DECISION + LIVE WEBSITE SYNC
// =========================================================================
void processVehicleArrival() {
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("VEHICLE DETECTED");
  lcd.setCursor(0, 1);
  lcd.print("Scanning AI...");

  // Check if parking is already full (S = 0)
  if (slotsLeft <= 0) {
    lcd.clear();
    lcd.setCursor(0, 0);
    lcd.print("HUB FULL (0/15)");
    lcd.setCursor(0, 1);
    lcd.print("REROUTE TO HUB B");
    beepBuzzer(3, 180);
    delay(2500);
    showIdleScreen();
    return;
  }

  // Request Vehicle Scan from Python Vision Server
  HTTPClient http;
  http.begin(PYTHON_SERVER_URL);
  http.setTimeout(5000);
  int httpCode = http.GET();

  if (httpCode == 200) {
    String payload = http.getString();
    Serial.println("AI Response: " + payload);

    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, payload);

    if (!err && doc["verified"] == true) {
      String plate     = doc["plate"]     | "DL1CAB1234";
      String carName   = doc["car_name"]  | "Hyundai Creta";
      String color     = doc["color"]     | "White";
      String owner     = doc["owner"]     | "Verified Driver";
      String entryTime = doc["entry_time"]| "05:30 PM";

      // Decrement available slots
      slotsLeft--;

      // Display Car Name & Model on LCD1602 (Screen 1)
      lcd.clear();
      lcd.setCursor(0, 0);
      lcd.print(carName.substring(0, 16));
      lcd.setCursor(0, 1);
      lcd.print(color + " | S:" + String(slotsLeft));

      // Push Vehicle & Updated Slots to Firebase (Updates Smart_park.html Live!)
      pushVehicleToFirebase(plate, carName, color, owner, entryTime);
      syncCapacityToFirebase();

      // Open Gate Barrier (G = 1)
      openGateSequence(plate);
    } else {
      lcd.clear();
      lcd.setCursor(0, 0);
      lcd.print("SCAN UNVERIFIED");
      lcd.setCursor(0, 1);
      lcd.print("TRY AGAIN / MANUAL");
      beepBuzzer(2, 150);
      delay(2000);
    }
  } else {
    Serial.printf("HTTP Error: %d\n", httpCode);
    lcd.clear();
    lcd.setCursor(0, 0);
    lcd.print("VISION OFFLINE");
    lcd.setCursor(0, 1);
    lcd.print("CHECK SERVER IP");
    beepBuzzer(2, 200);
    delay(2000);
  }

  http.end();
  showIdleScreen();
}

// =========================================================================
// GATE SERVO + LED + LCD PLATE CYCLE
// =========================================================================
void openGateSequence(String plate) {
  digitalWrite(RED_LED_PIN, LOW);
  digitalWrite(GREEN_LED_PIN, HIGH);
  beepBuzzer(1, 120);
  barrierServo.write(GATE_OPEN_ANGLE);

  delay(2200); // Let driver read Car Name on Screen 1

  // Screen 2: Number Plate & Gate Open Confirmation
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print(plate.substring(0, 16));
  lcd.setCursor(0, 1);
  lcd.print("GATE: OPEN");

  delay(2800); // Keep barrier raised for vehicle to pass

  // Close Barrier
  barrierServo.write(GATE_CLOSED_ANGLE);
  digitalWrite(GREEN_LED_PIN, LOW);
  digitalWrite(RED_LED_PIN, HIGH);
}

void triggerManualEntry() {
  if (slotsLeft > 0) slotsLeft--;
  syncCapacityToFirebase();

  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("MANUAL OVERRIDE");
  lcd.setCursor(0, 1);
  lcd.print("SLOTS LEFT: " + String(slotsLeft));

  openGateSequence("OPERATOR PASS");
  showIdleScreen();
}

void handleEmergencyStop() {
  emergencyActive = true;
  barrierServo.write(GATE_CLOSED_ANGLE);
  digitalWrite(GREEN_LED_PIN, LOW);
  digitalWrite(RED_LED_PIN, HIGH);
  tone(BUZZER_PIN, 1000);

  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("!! EMERGENCY !!");
  lcd.setCursor(0, 1);
  lcd.print("GATE LOCKED");
  delay(200);
}

void showIdleScreen() {
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("CHANDNI CHOWK");
  lcd.setCursor(0, 1);
  lcd.print("SLOTS LEFT: " + String(slotsLeft) + "/" + String(TOTAL_SLOTS));
}

void beepBuzzer(int count, int durationMs) {
  for (int i = 0; i < count; i++) {
    tone(BUZZER_PIN, 2000);
    delay(durationMs);
    noTone(BUZZER_PIN);
    if (i < count - 1) delay(100);
  }
}

// =========================================================================
// FIREBASE REALTIME DATABASE HTTPS REST SYNC
// =========================================================================
void syncCapacityToFirebase() {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClientSecure client;
  client.setInsecure(); // Skip root CA certificate check for fast hackathon HTTPS

  HTTPClient https;
  String url = String(FIREBASE_HOST) + "/.json";
  https.begin(client, url);
  https.addHeader("Content-Type", "application/json");

  String jsonBody = "{\"total_slots\":" + String(TOTAL_SLOTS) +
                    ",\"slots_left\":" + String(slotsLeft) + "}";
  https.PATCH(jsonBody);
  https.end();
}

void pushVehicleToFirebase(String plate, String carName, String color, String owner, String entryTime) {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClientSecure client;
  client.setInsecure();

  // Create clean Firebase key without spaces (e.g., "DL1CAB1234")
  String cleanKey = plate;
  cleanKey.replace(" ", "");

  HTTPClient https;
  String url = String(FIREBASE_HOST) + "/parked_vehicles/" + cleanKey + ".json";
  https.begin(client, url);
  https.addHeader("Content-Type", "application/json");

