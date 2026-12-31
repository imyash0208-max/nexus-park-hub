#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <LiquidCrystal.h>
#include <ESP32Servo.h>

// ================= USER CONFIG =================
const char* SERVER = "http://YOUR_LAPTOP_IP:8000/scan"; // <-- Your Laptop IPv4 + :8000

// ================= PIN DEFINITIONS =================
LiquidCrystal lcd(19, 23, 21, 22, 32, 33);

const int TRIG_PIN   = 5;
const int ECHO_PIN   = 18;
const int SERVO_PIN  = 13;
const int BUZZER_PIN = 27;

const int BTN_MANUAL = 26; // Green button
const int BTN_ESTOP  = 25; // Red button
const int LED_MANUAL = 14; // Blue/Green LED
const int LED_ESTOP  = 4;  // Red LED

// ================= SERVO ANGLES (FIXED) =================
const int GATE_CLOSED = 90;  // Horizontal closed position
const int GATE_OPEN   = 175; // Vertical open position

Servo gateServo;
int currentAngle = GATE_CLOSED;

bool manualOverride = false;
bool estopActive    = false;
bool armed          = true;

bool lastManualReading = HIGH;
bool lastEstopReading  = HIGH;
unsigned long lastManualDebounce = 0;
unsigned long lastEstopDebounce  = 0;
const unsigned long DEBOUNCE_MS  = 50;

String lastLine1 = "";
String lastLine2 = "";

void updateLCD(String line1, String line2) {
  if (line1 == lastLine1 && line2 == lastLine2) return;
  lastLine1 = line1;
  lastLine2 = line2;
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print(line1.substring(0, 16));
  lcd.setCursor(0, 1);
  lcd.print(line2.substring(0, 16));
}

void moveGateSmooth(int targetAngle) {
  if (currentAngle == targetAngle) return;
  int step = (targetAngle > currentAngle) ? 3 : -3;
  while (abs(targetAngle - currentAngle) > 3) {
    currentAngle += step;
    gateServo.write(currentAngle);
    delay(15);
  }
  currentAngle = targetAngle;
  gateServo.write(currentAngle);
}

void beep(int times, int durationMs) {
  for (int i = 0; i < times; i++) {
    digitalWrite(BUZZER_PIN, HIGH);
    delay(durationMs);
    digitalWrite(BUZZER_PIN, LOW);
    if (i < times - 1) delay(80);
  }
}

float getDistanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH, 25000);
  if (duration == 0) return 999.0;
  return (duration * 0.0343) / 2.0;
}

String scanPlate() {
  if (WiFi.status() != WL_CONNECTED) return "";
  HTTPClient http;
  String url = String(SERVER) + "/scan";
  http.begin(url);
  http.setTimeout(30000);
  int code = http.GET();
  String payload = (code == 200) ? http.getString() : "";
  http.end();
  return payload;
}

void setup() {
  Serial.begin(115200);

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  pinMode(BTN_MANUAL, INPUT_PULLUP);
  pinMode(BTN_ESTOP, INPUT_PULLUP);

  pinMode(LED_MANUAL, OUTPUT);
  pinMode(LED_ESTOP, OUTPUT);
  digitalWrite(LED_MANUAL, LOW);
  digitalWrite(LED_ESTOP, LOW);

  lcd.begin(16, 2);
  updateLCD("NEXUS PARK", "BOOTING...");

  ESP32PWM::allocateTimer(0);
  gateServo.setPeriodHertz(50);
  gateServo.attach(SERVO_PIN, 500, 2400);
  currentAngle = GATE_CLOSED;
  gateServo.write(currentAngle);

  // Put your Wi-Fi name and password directly inside the quotes below:
  WiFi.begin("YOUR_WIFI_SSID", "YOUR_WIFI_PASSWORD");
  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 25) {
    delay(400);
    tries++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("IP: " + WiFi.localIP().toString());
    updateLCD("NEXUS PARK", "READY");
  } else {
    updateLCD("NEXUS PARK", "OFFLINE READY");
  }
  beep(1, 100);
}

void loop() {
  bool readingEstop = digitalRead(BTN_ESTOP);
  if (readingEstop != lastEstopReading) {
    lastEstopDebounce = millis();
  }
  if ((millis() - lastEstopDebounce) > DEBOUNCE_MS) {
    static bool estopStableState = HIGH;
    if (readingEstop != estopStableState) {
      estopStableState = readingEstop;
      if (estopStableState == LOW) {
        estopActive = !estopActive;
        if (estopActive) {
          manualOverride = false;
          digitalWrite(LED_MANUAL, LOW);
          digitalWrite(LED_ESTOP, HIGH);
          beep(3, 120);
        } else {
          digitalWrite(LED_ESTOP, LOW);
          beep(1, 100);
        }
      }
    }
  }
  lastEstopReading = readingEstop;

  if (estopActive) {
    updateLCD("!! E-STOP !!", "GATE LOCKED");
    moveGateSmooth(GATE_CLOSED);
    delay(20);
    return;
  }

  bool readingManual = digitalRead(BTN_MANUAL);
  if (readingManual != lastManualReading) {
    lastManualDebounce = millis();
  }
  if ((millis() - lastManualDebounce) > DEBOUNCE_MS) {
    static bool manualStableState = HIGH;
    if (readingManual != manualStableState) {
      manualStableState = readingManual;
      if (manualStableState == LOW) {
        manualOverride = !manualOverride;
        digitalWrite(LED_MANUAL, manualOverride ? HIGH : LOW);
        beep(1, 80);
      }
    }
  }
  lastManualReading = readingManual;

  if (manualOverride) {
    updateLCD("MANUAL OVERRIDE", "GATE: OPEN");
    moveGateSmooth(GATE_OPEN);
    delay(20);
    return;
  }

  moveGateSmooth(GATE_CLOSED);
  updateLCD("NEXUS PARK", "READY");

  float d = getDistanceCm();
  if (d > 2.0 && d < 15.0 && armed) {
    armed = false;
    updateLCD("VEHICLE DETECTED", "SCANNING...");
    beep(1, 80);

    String res = scanPlate();
    Serial.println("Scan response: " + res);

    JsonDocument doc;
    if (res == "" || deserializeJson(doc, res)) {
      updateLCD("SERVER ERROR", "CHECK LAPTOP");
      delay(2000);
    } else if (!doc["verified"].as<bool>()) {
      updateLCD("NOT VERIFIED", "TRY AGAIN");
      beep(3, 150);
      delay(2000);
    } else if (doc["allow"].as<bool>()) {
      updateLCD(doc["plate"].as<String>(), "SLOTS: " + String(doc["slots"].as<int>()));
      beep(2, 90);
      moveGateSmooth(GATE_OPEN);
      delay(4000);
      moveGateSmooth(GATE_CLOSED);
    } else {
      updateLCD("ENTRY DENIED", doc["reason"].as<String>());
      beep(3, 150);
      delay(2500);
    }
  }

  if (d > 25.0) {
    armed = true;
  }

  delay(20);
}
