
import os
import re
import random
import ast
import operator
import platform
import threading
import webbrowser
import subprocess
from datetime import datetime, timedelta
from urllib.parse import quote_plus

import pyttsx3
import speech_recognition as sr
from plyer import notification


# ==========================================
#          PARASH JARVIS AI
# ==========================================

NAME = "Parash"
ASSISTANT = "Jarvis"

engine = pyttsx3.init()
engine.setProperty("rate", 175)
engine.setProperty("volume", 1.0)

recognizer = sr.Recognizer()

# Prevent overlapping speech.
speech_lock = threading.Lock()

# Safe arithmetic operations for the calculator.
OPERATORS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}


def speak(text):
    """Print a message and speak it aloud."""
    print(f"\n{ASSISTANT}: {text}")

    with speech_lock:
        engine.say(text)
        engine.runAndWait()


def notify(title, message):
    """Display a desktop notification."""
    try:
        notification.notify(
            title=title,
            message=message,
            app_name="Parash JARVIS",
            timeout=10
        )
    except Exception as error:
        print("Notification error:", error)


def listen():
    """Listen to the microphone and recognize speech."""
    try:
        with sr.Microphone() as source:
            print("\nListening... 🎤")

            recognizer.adjust_for_ambient_noise(
                source, duration=0.4
            )

            audio = recognizer.listen(
                source,
                timeout=5,
                phrase_time_limit=10
            )

        print("Recognizing...")

        command = recognizer.recognize_google(audio)
        command = command.lower().strip()

        print(f"{NAME}: {command}")

        return command

    except sr.WaitTimeoutError:
        return ""

    except sr.UnknownValueError:
        print("JARVIS: I couldn't understand that.")
        return ""

    except sr.RequestError:
        speak("My speech recognition service is unavailable.")
        return ""

    except (OSError, AttributeError) as error:
        print("Microphone error:", error)
        speak("I cannot access the microphone.")
        return ""


def safe_calculate(expression):
    """Evaluate basic arithmetic without using eval()."""

    expression = expression.replace("^", "**")

    if len(expression) > 100:
        raise ValueError("Expression is too long.")

    tree = ast.parse(expression, mode="eval")

    def evaluate(node):
        if isinstance(node, ast.Expression):
            return evaluate(node.body)

        if isinstance(node, ast.Constant):
            if type(node.value) in (int, float):
                if abs(node.value) > 1e12:
                    raise ValueError("Number is too large.")
                return node.value
            raise ValueError("Invalid number.")

        if isinstance(node, ast.BinOp):
            op_type = type(node.op)

            if op_type not in OPERATORS:
                raise ValueError("Unsupported operation.")

            if isinstance(node.op, ast.Pow):
                exponent = evaluate(node.right)

                if abs(exponent) > 10:
                    raise ValueError("Exponent is too large.")

                result = OPERATORS[op_type](
                    evaluate(node.left), exponent
                )
            else:
                result = OPERATORS[op_type](
                    evaluate(node.left),
                    evaluate(node.right)
                )

            if abs(result) > 1e100:
                raise ValueError("Result is too large.")

            return result

        if isinstance(node, ast.UnaryOp):
            op_type = type(node.op)

            if op_type not in OPERATORS:
                raise ValueError("Unsupported operation.")

            return OPERATORS[op_type](evaluate(node.operand))

        raise ValueError("Invalid expression.")

    return evaluate(tree)


def set_reminder(seconds, message):
    """Schedule a reminder without blocking commands."""

    if seconds <= 0:
        speak("Please choose a future time.")
        return

    def reminder():
        notify("Parash JARVIS Reminder", message)
        speak(f"Reminder, Parash. {message}")

    timer = threading.Timer(seconds, reminder)
    timer.daemon = True
    timer.start()

    speak(f"Reminder set. I'll remind you about {message}.")


def open_application(app):
    """Open a few common Windows applications."""

    if platform.system() != "Windows":
        speak("Application shortcuts are configured for Windows.")
        return

    apps = {
        "notepad": ["notepad.exe"],
        "calculator": ["calc.exe"],
        "paint": ["mspaint.exe"],
    }

    if app in apps:
        try:
            subprocess.Popen(apps[app])
            speak(f"Opening {app}.")
        except OSError:
            speak(f"I couldn't open {app}.")
    else:
        speak("That application is not in my approved app list.")


def handle_command(command):
    """Understand commands and execute the matching action."""

    if not command:
        return True

    # Greetings
    if any(word in command for word in [
        "hello", "hey jarvis", "hi jarvis"
    ]):
        speak(f"Hello, {NAME}. All systems are ready.")

    # Time
    elif "time" in command:
        current_time = datetime.now().strftime("%I:%M %p")
        speak(f"Parash, the time is {current_time}.")

    # Date
    elif "date" in command or "today" in command:
        current_date = datetime.now().strftime(
            "%A, %d %B %Y"
        )
        speak(f"Today is {current_date}.")

    # Identity
    elif "who are you" in command:
        speak(
            "I am JARVIS, Parash's personal desktop assistant."
        )

    # Websites
    elif "open youtube" in command:
        webbrowser.open("https://www.youtube.com")
        speak("Opening YouTube.")

    elif "open google" in command:
        webbrowser.open("https://www.google.com")
        speak("Opening Google.")

    elif "open github" in command:
        webbrowser.open("https://github.com")
        speak("Opening GitHub.")

    # Search
    elif command.startswith("search for "):
        query = command.replace("search for ", "", 1)
        url = (
            "https://www.google.com/search?q="
            + quote_plus(query)
        )
        webbrowser.open(url)
        speak(f"Searching Google for {query}.")

    # Applications
    elif "open notepad" in command:
        open_application("notepad")

    elif "open calculator" in command:
        open_application("calculator")

    elif "open paint" in command:
        open_application("paint")

    # Calculator
    elif command.startswith("calculate "):
        expression = command[len("calculate "):].strip()

        try:
            result = safe_calculate(expression)
            speak(f"The answer is {result}.")
        except Exception:
            speak(
                "I couldn't calculate that. "
                "Try an expression like 25 * 8."
            )

    # Jokes
    elif "joke" in command:
        jokes = [
            "Why do programmers prefer dark mode? "
            "Because light attracts bugs!",
            "There are 10 kinds of people: "
            "those who understand binary and those who don't.",
            "Why did the computer get glasses? "
            "Because it lost its focus."
        ]

        speak(random.choice(jokes))

    # Reminders: "remind me in 10 minutes to study"
    elif command.startswith("remind me in "):
        match = re.match(
            r"remind me in (\d+)\s+"
            r"(seconds?|minutes?|hours?)\s+to\s+(.+)",
            command
        )

        if match:
            amount = int(match.group(1))
            unit = match.group(2)
            message = match.group(3).strip()

            if unit.startswith("second"):
                seconds = amount
            elif unit.startswith("minute"):
                seconds = amount * 60
            else:
                seconds = amount * 3600

            if amount == 0 or seconds > 365 * 24 * 3600:
                speak("Please choose a time between one second and one year.")
            else:
                set_reminder(seconds, message)
        else:
            speak(
                "Say, remind me in 10 minutes to study."
            )

    # Quick notification
    elif command.startswith("notify me "):
        message = command.replace("notify me ", "", 1)
        notify("Parash JARVIS", message)
        speak("Your notification has been sent.")

    # Help
    elif "help" in command or "what can you do" in command:
        speak(
            "I can tell the time and date, open websites "
            "and approved apps, search Google, calculate "
            "expressions, tell jokes, and set reminders."
        )

    # Exit
    elif command in ["exit", "quit", "stop jarvis", "goodbye"]:
        speak(f"Goodbye, {NAME}. JARVIS signing off.")
        return False

    else:
        speak(
            "I don't know that command yet, Parash. "
            "Say help to hear my available commands."
        )

    return True


def main():
    print("=" * 50)
    print("       PARASH JARVIS AI ASSISTANT")
    print("=" * 50)

    speak(
        f"Welcome back, {NAME}. "
        "JARVIS is online and ready."
    )

    notify(
        "PARASH JARVIS",
        "Your personal assistant is now online!"
    )

    speak(
        "You can give me voice commands. "
        "Say help to hear what I can do."
    )

    running = True

    while running:
        try:
            command = listen()
            running = handle_command(command)

        except KeyboardInterrupt:
            print("\nJARVIS stopped.")
            break


if __name__ == "__main__":
    main()

