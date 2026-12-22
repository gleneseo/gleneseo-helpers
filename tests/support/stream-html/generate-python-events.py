"""Writes python-events.json: the events Python's HTMLParser streams for each HTML snippet in cases.json.

Run it with `npm run generate:stream-html-python-events`; README.md says when. It refuses any Python
but 3.12, the version job-tracking's parse_postings.py runs on, since html.parser behaves differently
across Python versions.
"""
import json
import sys
from html.parser import HTMLParser
from pathlib import Path

HERE = Path(__file__).resolve().parent


class EventRecorder(HTMLParser):
    """Records start tags, text and end tags the way stream-html.test.ts compares them."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.events: list[list] = []

    def handle_starttag(self, tag, attrs):
        self.events.append(["start", tag, dict(attrs)])

    def handle_endtag(self, tag):
        self.events.append(["end", tag])

    def handle_data(self, data):
        if self.events and self.events[-1][0] == "text":
            self.events[-1][1] += data
        else:
            self.events.append(["text", data])


if sys.version_info[:2] != (3, 12):
    sys.exit(f"needs Python 3.12, the version parse_postings.py runs on; this is {sys.version.split()[0]}")

cases = json.loads((HERE / "cases.json").read_text(encoding="utf-8"))
events = {}
for name, html in cases.items():
    recorder = EventRecorder()
    recorder.feed(html)
    recorder.close()
    events[name] = recorder.events
(HERE / "python-events.json").write_text(json.dumps(events, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
