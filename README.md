🅿️ NEXUS PARK — Chandni Chowk Peripheral Smart Parking Hub (NODE_04)

NEXUS PARK is a full-stack edge-to-cloud smart parking hub and automated barrier gate system engineered to reduce vehicular congestion in historic high-density zones like Chandni Chowk, Old Delhi. By intercepting private vehicles at a 15-bay peripheral hub (NODE_04) using automated license plate recognition (ALPR) and deterministic embedded hardware, commuters can park at the perimeter and transition smoothly to last-mile shuttles.
📺 Featured Build on YT Silicon Lab — Engineering a Smart Parking Hub for Chandni Chowk | ESP32 + EasyOCR + FastAPI

🏗️ System Architecture

Show Code
Download diagram SVG
1. Edge Sensing & Actuation (Hardware): An ESP32 DevKit V1 monitors vehicle presence via an HC-SR04 ultrasonic sensor (with a 1kΩ / 2kΩ 3.3V voltage divider on ECHO), displays live messages on a 16×2 parallel LCD, enforces hardware E-STOP & Manual Override buttons, and actuates an SG90 micro servo barrier powered by an isolated 4×AA external battery rail.
2. Computer Vision Edge Server: A local FastAPI service captures webcam frames and extracts Indian registration plates (DL XX XX XXXX) using OpenCV and EasyOCR.
3. Cloud Backend (src/ & server.js): A Node.js + Express + Mongoose REST API backed by MongoDB Atlas manages singleton hub state (NODE_04), 15-bay slot allocation, duplicate active plate prevention, E-STOP lockdown persistence, and vehicle session logs.
4. Command Dashboard (Nexus_Park_Frontend/): A dark-mode futuristic web interface (Smart_park.html, Smart_park.css, Smart_park.js) providing real-time bay telemetry, live search, simulated gate entry/exit controls, and emergency lockdown toggles.

📂 Repository Structure

Show Code
Download diagram SVG

⚙️ Tech Stack

• Backend: Node.js, Express.js, Mongoose, MongoDB Atlas, CORS
• Frontend: HTML5, CSS3, Vanilla JavaScript (Fetch API polling & live DOM telemetry)
• Edge & Hardware (Companion Layer): ESP32 (Arduino C++), Python 3.11, FastAPI, Uvicorn, OpenCV, EasyOCR
• Deployment: Render (Cloud API) & GitHub

🚀 Running Locally


1. Clone the Repository

bash
git clone https://github.com/imyash0208-max/nexus-park-hub.git
cd nexus-park-hub
Use code with caution.

2. Install Dependencies

bash
npm install
Use code with caution.

3. Configure Environment Variables

Create a .env file in the root directory and add your MongoDB Atlas connection string:
env
PORT=3000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/nexus_park?retryWrites=true&w=majority
Use code with caution.

4. Start the Backend Server

bash
node server.js
Use code with caution.
The API will start on http://localhost:3000. Open Nexus_Park_Frontend/Smart_park.html in your browser (or via VS Code Live Server) to interact with the dashboard.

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

\(\text{OPEN\_GATE}=\neg \text{E\_STOP}\cdot \Big[\big(\text{CAR\_DETECTED}\cdot \text{VERIFIED}\cdot (\text{SLOT\_AVAILABLE}+\text{SHUTTLE\_PRIORITY})\big)+\text{MANUAL\_OVERRIDE}\Big]\)

👨‍💻 Author

Yash Tyagi — B.Tech Electronics & Communication Engineering (ECE)
📺 YouTube: YT Silicon Lab
🔗 GitHub: @imyash0208-max