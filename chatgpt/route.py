"""Attach the chemistry analysis endpoint to the private study app."""
import json
from pathlib import Path
import subprocess
from flask import abort, jsonify, request, session

RUNTIME = Path.home() / ".local/share/weakness-study/chemistry-quiz-chatgpt"


def register(app, owner):
    @app.route("/api/chemistry-quiz/analysis", methods=["GET", "POST"])
    @owner
    def chemistry_quiz_analysis():
        if session.get("username") != "owner" or session.get("role") != "admin":
            abort(403)
        if request.method == "GET":
            return jsonify(csrf=session["csrf"]), 200, {"Cache-Control": "no-store"}
        if request.content_length is None or request.content_length > 40000:
            abort(413)
        payload = request.get_json(silent=True)
        attempts = payload.get("attempts") if isinstance(payload, dict) else None
        if attempts is None:
            mistakes = payload.get("mistakes") if isinstance(payload, dict) else None
            if not isinstance(mistakes, list) or not 1 <= len(mistakes) <= 25:
                abort(400)
            attempts = mistakes
        else:
            if not isinstance(attempts, list) or len(attempts) != 20:
                abort(400)
            if any(not isinstance(entry, dict) or type(entry.get("index")) is not int
                   or (entry.get("selected") is not None and type(entry["selected"]) is not bool)
                   or "selected" not in entry or type(entry.get("review")) is not bool
                   for entry in attempts):
                abort(400)
        if any(not 0 <= (entry if type(entry) is int else entry.get("index", -1)
                        if isinstance(entry, dict) else -1) < 100000 for entry in attempts):
            abort(400)
        try:
            result = subprocess.run(
                ["/usr/bin/flock", "-n", str(RUNTIME / "analysis.lock"),
                 str(RUNTIME / "node"), str(RUNTIME / "analyze.mjs")],
                input=json.dumps(attempts), text=True, capture_output=True,
                cwd=RUNTIME, timeout=45, check=True,
            )
            return jsonify(analysis=result.stdout), 200, {"Cache-Control": "no-store"}
        except (OSError, subprocess.SubprocessError):
            return jsonify(error="分析を実行できませんでした。少し待ってからお試しください。"), 503
