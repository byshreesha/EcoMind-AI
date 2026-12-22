import os
from dotenv import load_dotenv
from google import genai

load_dotenv()

API_KEY = os.getenv("GEMINI_API_KEY")
MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")

print("\n========== ECOMIND AI CONNECTION TEST ==========")

if not API_KEY:
    print("ERROR: GEMINI_API_KEY was not found in .env")
    raise SystemExit(1)

print("API key loaded: YES")
print("Model:", MODEL)
print("Connecting to Gemini...\n")

try:
    client = genai.Client(api_key=API_KEY)

    response = client.models.generate_content(
        model=MODEL,
        contents="Reply with exactly: EcoMind connection successful."
    )

    answer = response.text

    if answer:
        print("SUCCESS!")
        print("Gemini response:", answer)
    else:
        print("ERROR: Gemini returned an empty response.")

except Exception as error:
    message = str(error).replace(API_KEY, "[HIDDEN]")
    print("CONNECTION FAILED")
    print("Error type:", type(error).__name__)
    print("Error details:", message)

print("\n================================================")