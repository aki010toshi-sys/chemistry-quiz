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
        mistakes = payload.get("mistakes") if isinstance(payload, dict) else None
        if not isinstance(mistakes, list) or not 1 <= len(mistakes) <= 25:
            abort(400)
        if any(type(index) is not int or index < 0 for index in mistakes):
            abort(400)
        try:
            result = subprocess.run(
                ["/usr/bin/flock", "-n", str(RUNTIME / "analysis.lock"),
                 str(RUNTIME / "node"), str(RUNTIME / "analyze.mjs")],
                input=json.dumps(mistakes), text=True, capture_output=True,
                cwd=RUNTIME, timeout=45, check=True,
            )
            return jsonify(analysis=result.stdout), 200, {"Cache-Control": "no-store"}
        except (OSError, subprocess.SubprocessError):
            return jsonify(error="分析を実行できませんでした。少し待ってからお試しください。"), 503
