
import os
import re
import csv
import io
import logging
import time
from pathlib import Path

from flask import Flask, request, jsonify, render_template
from dotenv import load_dotenv
from google import genai
from google.genai import types

from pypdf import PdfReader
from docx import Document
from openpyxl import load_workbook
from pptx import Presentation


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

app = Flask(__name__)
app.config["JSON_SORT_KEYS"] = False
app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024

logging.basicConfig(level=logging.INFO)

API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()

client = None

if API_KEY:
    try:
        client = genai.Client(api_key=API_KEY)
        logging.info("Gemini client initialized.")
    except Exception:
        logging.exception("Gemini client initialization failed.")
else:
    logging.warning("GEMINI_API_KEY was not found.")


# --------------------------------------------------
# LOAD KNOWLEDGE BASE
# --------------------------------------------------

KNOWLEDGE_FILE = (
    BASE_DIR / "knowledge_base" / "energy_conservation_knowledge.txt"
)

try:
    KNOWLEDGE_BASE = KNOWLEDGE_FILE.read_text(encoding="utf-8")
except Exception:
    KNOWLEDGE_BASE = ""
    logging.exception("Could not load knowledge base.")


# --------------------------------------------------
# LOCAL ANSWERS FOR COMMON QUESTIONS
# --------------------------------------------------

LOCAL_ANSWERS = [
    (
        r"phantom|standby power|vampire power",
        """Phantom electricity consumption, also called standby power, is the electricity used by devices even when they are switched off but remain plugged in.

Examples:
1. TVs in standby mode.
2. Phone chargers left plugged in.
3. Computers in sleep mode.

How to reduce it:
- Unplug chargers when not in use.
- Switch off power strips.
- Completely turn off devices instead of leaving them on standby."""
    ),

    (
        r"solar energy|solar power",
        """Solar energy is renewable energy obtained from sunlight using solar panels.

Advantages:
1. It is renewable and clean.
2. It reduces electricity bills.
3. It produces no direct air pollution during operation.

Disadvantages:
1. Installation can be expensive.
2. Energy production depends on sunlight.
3. Batteries may be needed for storage."""
    ),

    (
        r"renewable energy",
        """Renewable energy comes from natural sources that are replenished continuously.

Examples include:
1. Solar energy.
2. Wind energy.
3. Hydropower.
4. Geothermal energy.
5. Biomass.

Renewable energy reduces dependence on fossil fuels and helps lower greenhouse gas emissions."""
    ),

    (
        r"air conditioner|\bAC\b|cooling",
        """You can reduce the electricity used by an air conditioner by:

1. Setting the temperature around 24–26°C.
2. Cleaning filters regularly.
3. Keeping doors and windows closed.
4. Using ceiling fans along with the AC.
5. Choosing an energy-efficient inverter AC."""
    ),

    (
        r"refrigerator|fridge",
        """To save electricity when using a refrigerator:

1. Avoid opening the door unnecessarily.
2. Keep the refrigerator away from heat sources.
3. Allow hot food to cool before storing it.
4. Check that the door seal is tight.
5. Maintain the recommended temperature.
6. Defrost manually when required."""
    ),

    (
        r"\bLED\b|lighting|light bulbs",
        """LED bulbs use considerably less electricity than traditional incandescent bulbs.

Ways to save electricity through lighting:
1. Replace old bulbs with LEDs.
2. Switch off lights when leaving a room.
3. Use natural daylight whenever possible.
4. Choose appropriate lighting for each space."""
    ),

    (
        r"wind energy|wind power",
        """Wind energy is renewable energy produced by converting the movement of air into electricity using wind turbines.

Advantages:
1. It is renewable.
2. It produces no direct air pollution during operation.
3. It reduces dependence on fossil fuels.

Limitations:
1. It depends on wind availability.
2. Installation requires suitable locations.
3. Initial investment can be high."""
    ),

    (
        r"hydropower|hydroelectric",
        """Hydropower generates electricity by using moving or falling water to turn turbines.

Advantages:
1. It is renewable.
2. It can generate large amounts of electricity.
3. It produces low direct emissions during operation.

Limitations include high construction costs and possible environmental impacts on rivers and surrounding ecosystems."""
    ),

    (
        r"electricity bill|electricity cost|power bill",
        """You can reduce your electricity bill by:

1. Switching off unused appliances.
2. Using LED lighting.
3. Choosing energy-efficient appliances.
4. Reducing unnecessary AC usage.
5. Unplugging devices that consume standby power.
6. Monitoring monthly electricity consumption."""
    ),

    (
        r"energy efficiency|efficient energy",
        """Energy efficiency means using less energy to perform the same task.

Examples:
1. Using LED bulbs instead of incandescent bulbs.
2. Choosing energy-efficient appliances.
3. Improving building insulation.
4. Switching off unused electrical devices.

Energy efficiency reduces electricity costs and environmental impact."""
    ),

    (
        r"save electricity|saving electricity|reduce.*electricity consumption|conserve electricity",
        """Here are practical ways to reduce electricity consumption at home:

1. Switch off lights and appliances when not in use.
2. Replace traditional bulbs with LEDs.
3. Unplug chargers and devices to reduce standby power.
4. Use air conditioning efficiently.
5. Choose energy-efficient appliances.
6. Make use of natural daylight.
7. Monitor your electricity usage regularly."""
    ),

    (
        r"sustainable habits|sustainability|eco friendly",
        """Simple sustainable habits include:

1. Switching off unused electrical appliances.
2. Using reusable products.
3. Saving water.
4. Using public transport when possible.
5. Reducing waste and recycling.
6. Choosing energy-efficient appliances.
7. Using renewable energy where practical.

Small daily actions can collectively reduce environmental impact."""
    ),
]


# --------------------------------------------------
# QUESTION CLASSIFICATION
# --------------------------------------------------

def is_ac_price_question(question):
    text = question.lower()

    mentions_ac = bool(
        re.search(r"\b(?:ac|air conditioner|air conditioning)\b", text)
    )

    asks_price = bool(
        re.search(
            r"\b(?:how much|price|cost|expensive|rate|"
            r"buy|purchase|budget|under|worth)\b",
            text
        )
    )

    return mentions_ac and asks_price


def get_local_answer(question):
    question_lower = question.lower()

    # Handle AC purchase price questions BEFORE AC energy-saving tips.
    if is_ac_price_question(question):
        return """The approximate price of an air conditioner in India is:

1. 1-ton AC: ₹25,000–₹40,000.
2. 1.5-ton AC: ₹30,000–₹55,000.
3. 2-ton AC: ₹40,000–₹70,000.

Prices depend on the brand, capacity, star rating, inverter technology and features.

For a typical bedroom, a 1.5-ton AC is a common option. The right capacity depends on room size, sunlight and other factors.

These are approximate price ranges, not live retailer quotations."""

    # Handle all other common questions.
    for pattern, answer in LOCAL_ANSWERS:
        if re.search(pattern, question_lower, re.IGNORECASE):
            return answer

    return None


# --------------------------------------------------
# ELECTRICITY CALCULATOR
# --------------------------------------------------

def calculate_electricity(question):
    text = question.lower()

    if not any(word in text for word in [
        "calculate", "consumption", "units", "kwh", "electricity used"
    ]):
        return None

    watts = re.search(r"(\d+(?:\.\d+)?)\s*(?:w|watts)\b", text)
    hours = re.search(r"(\d+(?:\.\d+)?)\s*(?:hours|hour|hrs|hr)\b", text)
    days = re.search(r"(\d+(?:\.\d+)?)\s*days?\b", text)

    if not watts or not hours:
        return None

    power = float(watts.group(1))
    daily_hours = float(hours.group(1))
    number_of_days = float(days.group(1)) if days else 1

    units = (power * daily_hours * number_of_days) / 1000

    rate_match = re.search(
        r"(?:rate|cost|price)\s*(?:of)?\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)",
        text
    )

    result = (
        "Electricity Consumption Calculation\n\n"
        f"Power = {power:g} watts\n"
        f"Usage = {daily_hours:g} hours per day\n"
        f"Duration = {number_of_days:g} days\n\n"
        "Formula:\n"
        "Units = (Power × Hours × Days) / 1000\n\n"
        f"Units = ({power:g} × {daily_hours:g} × "
        f"{number_of_days:g}) / 1000\n\n"
        f"Total electricity consumption = {units:.2f} units (kWh)."
    )

    if rate_match:
        rate = float(rate_match.group(1))
        result += f"\nEstimated cost = ₹{units * rate:.2f}."

    return result


# --------------------------------------------------
# KNOWLEDGE BASE RETRIEVAL
# --------------------------------------------------

def retrieve_knowledge(question):
    if not KNOWLEDGE_BASE.strip():
        return ""

    words = {
        word for word in re.findall(r"[a-zA-Z]{3,}", question.lower())
    }

    if not words:
        return ""

    paragraphs = re.split(r"\n\s*\n", KNOWLEDGE_BASE)
    scored = []

    for paragraph in paragraphs:
        paragraph_words = set(
            re.findall(r"[a-zA-Z]{3,}", paragraph.lower())
        )

        overlap = len(words & paragraph_words)

        if overlap:
            scored.append((overlap, paragraph.strip()))

    scored.sort(key=lambda item: item[0], reverse=True)

    return "\n\n".join(
        paragraph for _, paragraph in scored[:3]
    )[:3500]


# --------------------------------------------------
# DOCUMENT TEXT EXTRACTION
# --------------------------------------------------

def extract_document_text(file_bytes, filename):
    extension = Path(filename).suffix.lower()

    try:
        if extension == ".txt":
            return file_bytes.decode("utf-8", errors="replace")

        elif extension == ".csv":
            text_data = file_bytes.decode("utf-8-sig", errors="replace")
            reader = csv.reader(io.StringIO(text_data))
            return "\n".join(
                " | ".join(row) for row in reader
            )

        elif extension == ".pdf":
            reader = PdfReader(io.BytesIO(file_bytes))
            pages = []

            for page_number, page in enumerate(reader.pages, start=1):
                page_text = page.extract_text() or ""

                if page_text.strip():
                    pages.append(
                        f"Page {page_number}:\n{page_text}"
                    )

            return "\n\n".join(pages)

        elif extension == ".docx":
            document = Document(io.BytesIO(file_bytes))

            paragraphs = [
                paragraph.text
                for paragraph in document.paragraphs
                if paragraph.text.strip()
            ]

            for table in document.tables:
                for row in table.rows:
                    paragraphs.append(
                        " | ".join(cell.text for cell in row.cells)
                    )

            return "\n".join(paragraphs)

        elif extension == ".xlsx":
            workbook = load_workbook(
                io.BytesIO(file_bytes),
                read_only=True,
                data_only=True
            )

            output = []

            for sheet in workbook.worksheets:
                output.append(f"Sheet: {sheet.title}")

                for row in sheet.iter_rows(values_only=True):
                    values = [
                        str(value) if value is not None else ""
                        for value in row
                    ]

                    if any(values):
                        output.append(" | ".join(values))

            workbook.close()
            return "\n".join(output)

        elif extension == ".pptx":
            presentation = Presentation(io.BytesIO(file_bytes))
            slides_text = []

            for slide_number, slide in enumerate(
                presentation.slides, start=1
            ):
                slide_content = []

                for shape in slide.shapes:
                    if hasattr(shape, "text") and shape.text.strip():
                        slide_content.append(shape.text)

                    if shape.has_table:
                        for row in shape.table.rows:
                            slide_content.append(
                                " | ".join(cell.text for cell in row.cells)
                            )

                if slide_content:
                    slides_text.append(
                        f"Slide {slide_number}:\n"
                        + "\n".join(slide_content)
                    )

            return "\n\n".join(slides_text)

    except Exception:
        logging.exception("Could not read uploaded file: %s", filename)

        raise ValueError(
            f"I couldn't read '{filename}'. Please check that the file is valid."
        )

    raise ValueError(f"Unsupported file format: {extension}")


# --------------------------------------------------
# FILE VALIDATION AND GEMINI CONTENT
# --------------------------------------------------

ALLOWED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".webp",
    ".pdf", ".docx", ".txt", ".csv",
    ".xlsx", ".pptx"
}

IMAGE_MIME_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp"
}


def prepare_uploaded_files(uploaded_files):
    contents = []
    file_names = []

    for uploaded_file in uploaded_files:
        if not uploaded_file or not uploaded_file.filename:
            continue

        filename = Path(uploaded_file.filename).name
        extension = Path(filename).suffix.lower()

        if extension not in ALLOWED_EXTENSIONS:
            raise ValueError(
                f"'{filename}' is not a supported file type."
            )

        file_bytes = uploaded_file.read()

        if not file_bytes:
            raise ValueError(f"'{filename}' is empty.")

        if len(file_bytes) > 10 * 1024 * 1024:
            raise ValueError(
                f"'{filename}' exceeds the 10 MB per-file limit."
            )

        file_names.append(filename)

        if extension in IMAGE_MIME_TYPES:
            mime_type = IMAGE_MIME_TYPES[extension]

            contents.append(
                types.Part.from_bytes(
                    data=file_bytes,
                    mime_type=mime_type
                )
            )

        else:
            extracted_text = extract_document_text(
                file_bytes, filename
            )

            if not extracted_text.strip():
                raise ValueError(
                    f"No readable text was found in '{filename}'. "
                    "Scanned PDFs may require text recognition."
                )

            contents.append(
                f"\n\nFILE: {filename}\n"
                f"CONTENT:\n{extracted_text[:40000]}"
            )

    return contents, file_names


# --------------------------------------------------
# GEMINI RESPONSE
# --------------------------------------------------

def generate_gemini_answer(question):
    if client is None:
        logging.error("Gemini is unavailable: client not initialized.")
        return None

    reference = retrieve_knowledge(question)

    prompt = f"""
You are EcoMind, an AI assistant specializing in energy conservation,
electricity saving, sustainability and environmental awareness.

Answer the user's actual question. Do not assume every question is asking
for electricity-saving tips.

Instructions:
- Understand the intent of the question before answering.
- If the user asks about the price or cost of a product, answer the price
  question directly. Do not replace it with energy-saving advice.
- Distinguish between buying cost, installation cost and running cost.
- If an exact current price is unavailable, clearly provide an estimate
  and say that prices vary.
- Use simple, understandable English.
- Give practical examples where useful.
- Use numbered points for lists.
- Avoid unnecessary introductions.
- Keep the answer concise but complete.
- If the question is unrelated to sustainability, still answer helpfully.
- Never claim to have checked live prices unless live price data is provided.

Reference knowledge:
{reference if reference else "No specific reference available."}

User question:
{question}
"""

    try:
        logging.info("Sending request to Gemini: %s", question[:100])

        response = client.models.generate_content(
            model=MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.4,
                max_output_tokens=500
            )
        )

        answer = response.text

        if answer and answer.strip():
            return answer.strip()

        logging.error("Gemini returned an empty response.")
        return None

    except Exception:
        logging.exception("Gemini API request failed.")
        return None


def generate_file_answer(question, file_contents, file_names):
    if client is None:
        return (
            "I couldn't connect to Gemini right now, so I couldn't "
            "analyse the uploaded files. Please try again later."
        )

    reference = retrieve_knowledge(question)

    prompt = f"""
You are EcoMind, an AI assistant specializing in energy conservation,
electricity saving, sustainability and environmental awareness.

The user has uploaded one or more files.

Uploaded filenames:
{", ".join(file_names)}

User's question:
{question if question else "Please analyse the uploaded files and explain their contents."}

Instructions:
- Carefully examine the uploaded images and document contents.
- Base your answer on the actual uploaded content.
- Do not invent information that is not present in the files.
- If the user asks about a particular value, figure, page, slide or section,
  use the relevant uploaded content.
- If information is missing or unclear, say so.
- Use simple, understandable English.
- Give numbered points where useful.
- Keep the response concise but complete.
- Connect the answer to energy conservation and sustainability when relevant.
- If multiple files are uploaded, consider all of them.

Additional EcoMind reference knowledge:
{reference if reference else "No additional reference available."}
"""

    try:
        gemini_contents = [prompt]

        for item in file_contents:
            gemini_contents.append(item)

        logging.info(
            "Sending file analysis request to Gemini for: %s",
            ", ".join(file_names)
        )

        response = client.models.generate_content(
            model=MODEL,
            contents=gemini_contents,
            config=types.GenerateContentConfig(
                temperature=0.4,
                max_output_tokens=1000
            )
        )

        answer = response.text

        if answer and answer.strip():
            return answer.strip()

        return "I couldn't analyse the uploaded files. Please try again."

    except Exception:
        logging.exception("Gemini file analysis failed.")

        return (
            "I couldn't analyse the uploaded files right now. "
            "Please try again later."
        )


# --------------------------------------------------
# MAIN ANSWER ROUTER
# --------------------------------------------------

def generate_answer(message):
    questions = [
        item.strip()
        for item in re.split(r"\n+|(?<=[?])\s+", message)
        if item.strip()
    ]

    if not questions:
        return "Please enter a question."

    answers = []

    for question in questions:
        # 1. Electricity calculations
        answer = calculate_electricity(question)

        # 2. Common local answers, including AC price questions
        if answer is None:
            answer = get_local_answer(question)

        # 3. Gemini for other questions
        if answer is None:
            answer = generate_gemini_answer(question)

        if answer is None:
            answer = (
                "I couldn't connect to Gemini right now. "
                "Please try again shortly."
            )

        answers.append(answer)

    return "\n\n".join(answers)


# --------------------------------------------------
# ROUTES
# --------------------------------------------------

@app.route("/")
def home():
    return render_template("index.html")


@app.route("/health")
def health():
    return jsonify({
        "status": "ok",
        "api_key_loaded": bool(API_KEY),
        "gemini_client_ready": client is not None,
        "model": MODEL,
        "knowledge_base_loaded": bool(KNOWLEDGE_BASE),
        "local_topics": len(LOCAL_ANSWERS),
        "file_upload_enabled": True,
        "supported_files": sorted(ALLOWED_EXTENSIONS)
    })


@app.route("/chat", methods=["POST"])
def chat():
    start_time = time.time()

    try:
        uploaded_files = request.files.getlist("files")

        # ------------------------------------------
        # FILE UPLOAD REQUEST
        # ------------------------------------------

        if uploaded_files and any(
            file.filename for file in uploaded_files
        ):
            message = request.form.get("message", "").strip()

            file_contents, file_names = prepare_uploaded_files(
                uploaded_files
            )

            if not file_contents:
                return jsonify({
                    "reply": "Please select a valid file to upload."
                }), 200

            reply = generate_file_answer(
                message,
                file_contents,
                file_names
            )

        # ------------------------------------------
        # NORMAL TEXT CHAT REQUEST
        # ------------------------------------------

        else:
            data = request.get_json(silent=True) or {}
            message = str(data.get("message", "")).strip()

            if not message:
                return jsonify({
                    "reply": "Please enter a question."
                }), 200

            logging.info("Received chat message.")
            reply = generate_answer(message)

        if not reply or not reply.strip():
            reply = "I couldn't generate an answer. Please try again."

        logging.info(
            "Chat request completed in %.2f seconds.",
            time.time() - start_time
        )

        return jsonify({"reply": reply}), 200

    except ValueError as error:
        logging.warning("File validation error: %s", error)

        return jsonify({
            "reply": str(error)
        }), 200

    except Exception:
        logging.exception("Unexpected /chat route error.")

        return jsonify({
            "reply": (
                "Something went wrong while processing your request. "
                "Please try again."
            )
        }), 200


@app.errorhandler(413)
def file_too_large(error):
    return jsonify({
        "reply": "Your upload is too large. The total upload limit is 20 MB."
    }), 413


# --------------------------------------------------
# START SERVER
# --------------------------------------------------

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False,
        use_reloader=False
    )
