🅿️ NEXUS PARK — Chandni Chowk Peripheral Smart Parking Hub (NODE_04)

NEXUS PARK is a full-stack edge-to-cloud smart parking hub and automated barrier gate system engineered to reduce vehicular congestion in historic high-density zones like Chandni Chowk, Old Delhi. By intercepting private vehicles at a 15-bay peripheral hub (NODE_04) using automated license plate recognition (ALPR) and deterministic embedded hardware, commuters can park at the perimeter and transition smoothly to last-mile shuttles.
📺 Featured Build on Yash Silicon Lab — Engineering a Smart Parking Hub for Chandni Chowk | ESP32 + EasyOCR + FastAPI

🏗️ System Architecture

Show Code
Download diagram SVG
1. Edge Sensing & Actuation (hardware/smart_gate.ino): An ESP32 DevKit V1 monitors vehicle presence via an HC-SR04 ultrasonic sensor (protected by a 1kΩ / 2kΩ 3.3V voltage divider on ECHO), displays live status on a 16×2 parallel LCD, enforces hardware E-STOP & Manual Override pushbuttons, and actuates an SG90 micro servo barrier powered by an isolated 4×AA external battery rail.
2. Computer Vision Edge Server (hardware/server.py): A local FastAPI service captures webcam frames and extracts Indian registration plates (DL XX XX XXXX) using OpenCV and EasyOCR.
3. Cloud Backend (src/ & server.js): A Node.js + Express + Mongoose REST API backed by MongoDB Atlas manages singleton hub state (NODE_04), 15-bay slot allocation, duplicate active plate prevention, E-STOP lockdown persistence, and vehicle session logs.
4. Command Dashboard (Nexus_Park_Frontend/): A dark-mode futuristic web interface (Smart_park.html, Smart_park.css, Smart_park.js) providing real-time bay telemetry, live search, simulated gate entry/exit controls, and emergency lockdown toggles.

📂 Repository Structure

Show Code
Download diagram SVG

⚙️ Tech Stack

• Embedded Hardware: ESP32 DevKit V1 (30-Pin), HC-SR04 Ultrasonic Sensor (1kΩ/2kΩ voltage divider), SG90 Micro Servo (external 4×AA 5V rail), 16×2 Parallel LCD, Status LEDs, Active Buzzer, Tactile E-STOP & Manual Buttons
• Edge Vision: Python 3.11, FastAPI, Uvicorn, OpenCV, EasyOCR
• Cloud Backend: Node.js, Express.js, Mongoose, MongoDB Atlas, CORS
• Frontend: HTML5, CSS3, Vanilla JavaScript (Fetch API polling & live DOM telemetry)

🚀 Running Locally


Part 1: Cloud / Local Node.js Backend & Dashboard

1. Clone the repository and install Node dependencies:bash
git clone https://github.com/imyash0208-max/nexus-park-hub.git
cd nexus-park-hub
npm install
Use code with caution.
2. Configure environment variables: Create a .env file in the root directory:env
PORT=3000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/nexus_park?retryWrites=true&w=majority
Use code with caution.
3. Start the backend server:bash
node server.js
Use code with caution.
Open Nexus_Park_Frontend/Smart_park.html in your browser (or via VS Code Live Server) to view the dashboard.

Part 2: Python FastAPI + EasyOCR Edge Server

1. Create a Python virtual environment and install dependencies:bash
cd hardware
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
Use code with caution.
2. Start the vision server on port 8000:bash
uvicorn server:app --host 0.0.0.0 --port 8000 --reload
Use code with caution.

Part 3: ESP32 Gate Firmware

1. Open hardware/smart_gate.ino in Arduino IDE (with the esp32 board package installed).
2. Update WIFI_SSID, WIFI_PASSWORD, and SERVER_URL (http://<YOUR_LAPTOP_IP>:8000/scan) at the top of the sketch.
3. Select DOIT ESP32 DEVKIT V1, choose your COM port, and click Upload.

🔌 Core API Endpoints (/hub)


Method	Endpoint	Description
GET
	/hub/state	Returns NODE_04 singleton status, E-STOP state, 15-bay capacity metrics, and active vehicle sessions (supports ?search= query).
POST
	/hub/entry	Validates Indian license plate format, checks E-STOP & duplicate active plates, and assigns the lowest available bay (1–15).
PATCH
	/hub/exit/:id	Marks a vehicle session as exited and frees its assigned parking bay.
PATCH
	/hub/estop	Toggles persistent hardware/software emergency stop lockdown across the hub.

🔌 Core API Endpoints (/hub)Export to Sheets

🧠 Gate Control Boolean Equation

text
OPEN_GATE = ¬E_STOP · [ ( CAR_DETECTED · VERIFIED · ( SLOT_AVAILABLE + SHUTTLE_PRIORITY ) ) + MANUAL_OVERRIDE ]
Use code with caution.

👨‍💻 Author

Yash Tyagi — B.Tech Electronics & Communication Engineering (ECE)
📺 YouTube: Yash Silicon Lab
🔗 GitHub: @imyash0208-max