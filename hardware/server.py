import re
import cv2
import easyocr
import requests
import numpy as np
from fastapi import FastAPI

app = FastAPI()
reader = easyocr.Reader(['en'], gpu=False)
SITE = "https://nexus-park-hub-1.onrender.com/hub"

# Camera: 0 = laptop's built-in camera.
# Phone: paste the IP Webcam snapshot link, e.g. "http://192.168.1"
CAMERA = 0

# Regex for Indian registration plates (e.g. DL 08 AK 6702, UP 14 CD 1234)
PLATE_RE = re.compile(r"\b([A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{4})\b")


def clean(text):
    return re.sub(r"[^A-Z0-9]", "", text.upper())


def format_plate(raw):
    c = clean(raw)
    m = re.match(r"^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{4})$", c)
    return f"{m.group(1)} {m.group(2)} {m.group(3)} {m.group(4)}" if m else raw.upper()


def grab_frame():
    if isinstance(CAMERA, str):  # phone
        try:
            data = requests.get(CAMERA, timeout=5).content
            return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        except Exception as e:
            print("Phone camera error:", e)
            return None

    cam = cv2.VideoCapture(CAMERA)  # laptop
    ok, frame = False, None
    for _ in range(15):
        ok, frame = cam.read()  # let exposure settle
    cam.release()
    return frame if ok else None


def read_plate():
    frame = grab_frame()
    if frame is None:
        return None

    # Read text with bounding boxes to preserve top-to-bottom line order
    results = reader.readtext(frame, detail=1)
    if not results:
        return None

    # Sort detected text blocks vertically (top to bottom)
    results.sort(key=lambda r: r[0][0][1])
    lines = [r[1].strip() for r in results if len(r[1].strip()) >= 2]
    print("OCR Lines:", lines)

    plate_display = None
    extra_lines = []

    for line in lines:
        upper = line.upper()
        # Strip optional labels like "PLATE:", "NAME:", "DRIVER:", "CAR:", "MODEL:"
        stripped = re.sub(
            r"^(PLATE|NO|NUMBER|NAME|DRIVER|CAR|VEHICLE|MODEL)\s*[:\-]\s*",
            "",
            line,
            flags=re.I,
        ).strip()

        m = PLATE_RE.search(upper)
        if m and not plate_display:
            plate_display = format_plate(m.group(1))
        elif stripped and not re.fullmatch(r"[\d\W]+", stripped):
            extra_lines.append(stripped.title())

    if not plate_display:
        return None

    driver_name = extra_lines[0] if len(extra_lines) >= 1 else "Walk-in Driver"
    car_model   = extra_lines[1] if len(extra_lines) >= 2 else "Registered Vehicle"
    tag         = "EV" if "EV" in car_model.upper() else "Sedan"

    return {
        "key": clean(plate_display),
        "plate": plate_display,
        "model": car_model,
        "vehicleName": f"{car_model} \u2022 {tag}",
        "driverName": driver_name,
    }


@app.get("/scan")
def scan(mode: str = ""):
    car = read_plate()
    if not car:
        return {"verified": False}

    key = car["key"]
    out = {"verified": True, "plate": car["plate"], "model": car["model"]}
    if mode == "check":
        return out

    deny = lambda why: {**out, "allow": False, "reason": why}
    try:
        state = requests.get(SITE + "/state", timeout=8).json()
        hub = state["hub"]
        if hub["operationalStatus"] == "ESTOP":
            return deny("HUB E-STOP")
        if any(clean(v["plate"]) == key for v in state.get("vehicles", [])):
            return deny("ALREADY INSIDE")
        if hub["availableSlots"] <= 0:
            return deny("LOT FULL")

        r = requests.post(
            SITE + "/entry",
            timeout=10,
            json={k: car[k] for k in ("plate", "vehicleName", "driverName")},
        )
        data = r.json()
        if not r.ok or not data.get("success"):
            print("Entry rejected:", data.get("message"))
            return deny("SEE DASHBOARD")

        return {**out, "allow": True, "slots": hub["availableSlots"] - 1}
    except Exception as e:
        print("Website error:", e)
        return {**out, "allow": False, "reason": "SITE OFFLINE"}
