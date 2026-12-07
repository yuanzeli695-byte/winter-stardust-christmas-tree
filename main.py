"""Start the Christmas tree show from a local HTTP origin."""

import argparse
import base64
import hashlib
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import quote, urlsplit
from urllib.request import urlopen


ROOT = Path(__file__).resolve().parent
THREE_DIRECTORY = ROOT / "vendor" / "three"
THREE_ARCHIVE = "https://registry.npmjs.org/three/-/three-0.180.0.tgz"
THREE_SHA512 = base64.b64decode(
    "o+qycAMZrh+TsE01GqWUxUIKR1AL0S8pq7zDkYOQw8GqfX8b8VoCKYUoHbhiX5j+7hr8XsuHDVU6+gkQJQKg9w=="
)
THREE_FILES = (
    "LICENSE",
    "build/three.core.min.js",
    "build/three.module.min.js",
    "examples/jsm/postprocessing/EffectComposer.js",
    "examples/jsm/postprocessing/MaskPass.js",
    "examples/jsm/postprocessing/OutputPass.js",
    "examples/jsm/postprocessing/Pass.js",
    "examples/jsm/postprocessing/RenderPass.js",
    "examples/jsm/postprocessing/ShaderPass.js",
    "examples/jsm/postprocessing/UnrealBloomPass.js",
    "examples/jsm/shaders/CopyShader.js",
    "examples/jsm/shaders/LuminosityHighPassShader.js",
    "examples/jsm/shaders/OutputShader.js",
)
RUNTIME_DIRECTORY = ROOT / ".runtime"
RUNTIME_PYTHON = RUNTIME_DIRECTORY / (
    "Scripts/python.exe" if sys.platform == "win32" else "bin/python"
)


def restore_three():
    missing = [
        name for name in THREE_FILES
        if not (THREE_DIRECTORY / name).is_file() or (THREE_DIRECTORY / name).stat().st_size == 0
    ]
    if not missing:
        return

    print("Restoring Three.js r180 from npm…", flush=True)
    limit = 16 * 1024 * 1024
    with urlopen(THREE_ARCHIVE, timeout=12) as response:
        archive = response.read(limit + 1)
    if len(archive) > limit or hashlib.sha512(archive).digest() != THREE_SHA512:
        raise ValueError("The Three.js archive failed its integrity check")

    THREE_DIRECTORY.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as package:
        with TemporaryDirectory(dir=THREE_DIRECTORY) as temporary:
            for name in missing:
                member = package.getmember(f"package/{name}")
                if not member.isfile():
                    raise ValueError(f"Invalid Three.js member: {name}")
                with package.extractfile(member) as source:
                    staging = Path(temporary) / Path(name).name
                    staging.write_bytes(source.read())
                target = THREE_DIRECTORY / name
                target.parent.mkdir(parents=True, exist_ok=True)
                staging.replace(target)


def photo_urls(folder):
    files = []
    for path in folder.glob("*"):
        if path.suffix.casefold() not in {".jpg", ".jpeg", ".png", ".webp"}:
            continue
        try:
            info = path.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISREG(info.st_mode):
            files.append((path.name, info))

    return [
        f"/assets/photos/{quote(name, safe='')}?v={info.st_mtime_ns:x}-{info.st_size:x}"
        for name, info in sorted(files, key=lambda item: natural_order(item[0]))[:8]
    ]


def natural_order(name):
    parts = re.split(r"([0-9]+)", name.casefold())
    return tuple(int(part) if index % 2 else part for index, part in enumerate(parts)), name


AUDIO_TYPES = {".mp3": "audio/mpeg", ".m4a": "audio/mp4"}
SINGLE_RANGE = re.compile(r"bytes=(\d*)-(\d*)", re.IGNORECASE | re.ASCII)


def music_files(folder):
    names = []
    if not folder.is_dir():
        return names
    for path in folder.iterdir():
        if path.suffix.casefold() not in AUDIO_TYPES:
            continue
        try:
            info = path.lstat()
            if stat.S_ISREG(info.st_mode) and info.st_size > 0:
                names.append(path.name)
        except FileNotFoundError:
            continue
    return sorted(names, key=natural_order)


def music_stem(text):
    return re.sub(r"^\d+[\s._-]+", "", Path(text).stem).strip()


def music_match_name(text):
    return " ".join(re.findall(r"[^\W_]+", text.casefold()))


def music_catalog(folder):
    names = music_files(folder)
    compat = {name.casefold() for name in music_files(folder / "compat")}
    try:
        manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8-sig"))
    except (OSError, UnicodeError, ValueError):
        manifest = None
    by_name = {name.casefold(): name for name in names}
    by_stem = {}
    for name in names:
        by_stem.setdefault(music_match_name(music_stem(name)), name)
    if not isinstance(manifest, list) or not any(isinstance(row, dict) for row in manifest):
        manifest = []
        for number, name in enumerate(names, 1):
            stem = music_stem(name)
            artist, delimiter, title = stem.partition(" - ")
            manifest.append({"track": number, "file": name, "title": title or stem or name,
                             "artist": artist.strip() if delimiter and title else ""})

    catalog = []
    for row in manifest:
        if not isinstance(row, dict):
            continue
        expected = row.get("file")
        if not isinstance(expected, str) or not expected or Path(expected).name != expected:
            continue
        artist = row.get("artist") if isinstance(row.get("artist"), str) else ""
        title = row.get("title") if isinstance(row.get("title"), str) else ""
        aliases = [music_stem(expected), f"{artist} - {title}", f"{title} - {artist}", title]
        source = by_name.get(expected.casefold())
        if not source:
            source = next((by_stem[alias] for text in aliases if (alias := music_match_name(text)) in by_stem), None)
        item = {**row, "available": bool(source), "compatAvailable": False}
        item.pop("sourceFile", None)
        if source:
            item["sourceFile"] = source
            item["compatAvailable"] = Path(source).with_suffix(".mp3").name.casefold() in compat
        catalog.append(item)
    return catalog


class StaticHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, **AUDIO_TYPES,
                      ".js": "text/javascript", ".json": "application/json"}
    range_length = None

    def send_head(self):
        self.range_length = None
        path = urlsplit(self.path).path
        assets = Path(self.directory) / "assets"
        if path == "/api/photos":
            return self.json_response({"photos": photo_urls(assets / "photos")})
        if path == "/api/music":
            return self.json_response(music_catalog(assets / "music"))
        local = Path(self.translate_path(path))
        if path.startswith("/assets/music/") and local.suffix.casefold() in AUDIO_TYPES and local.is_file():
            return self.music_response(local)
        return super().send_head()

    def json_response(self, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        return io.BytesIO(body)

    def music_response(self, path):
        try:
            source = path.open("rb")
        except OSError:
            return super().send_head()
        try:
            info = os.fstat(source.fileno())
            size = info.st_size
            modified = self.date_time_string(info.st_mtime)
            interval = SINGLE_RANGE.fullmatch(self.headers.get("Range", "").strip())
            partial = interval and any(interval.groups()) and self.headers.get("If-Range", modified) == modified
            start, end = 0, size - 1
            if partial:
                first, last = interval.groups()
                try:
                    if first:
                        start = int(first)
                        if last:
                            end = min(end, int(last))
                    else:
                        start = max(0, size - int(last))
                except ValueError:
                    start = size
                if start > end or start >= size:
                    self.send_response(416)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    source.close()
                    return None
                source.seek(start)
                self.range_length = end - start + 1
            self.send_response(206 if partial else 200)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Type", self.guess_type(str(path)))
            self.send_header("Last-Modified", modified)
            self.send_header("Content-Length", str(end - start + 1))
            if partial:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.end_headers()
            return source
        except BaseException:
            source.close()
            raise

    def copyfile(self, source, outputfile):
        try:
            if self.range_length is None:
                super().copyfile(source, outputfile)
                return
            remaining = self.range_length
            while remaining and (chunk := source.read(min(remaining, 128 * 1024))):
                outputfile.write(chunk)
                remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            # A seek or track switch can cancel a WebEngine media request mid-stream.
            return

    def log_request(self, code="-", size="-"):
        if isinstance(code, int) and code >= 400:
            super().log_request(code, size)


def bind_fullscreen_controls(window):
    from PyQt6.QtCore import QFile, QIODevice, QObject, QSettings, Qt, pyqtSignal, pyqtSlot
    from PyQt6.QtWebChannel import QWebChannel
    from PyQt6.QtWebEngineCore import QWebEngineScript

    settings = QSettings(str(RUNTIME_DIRECTORY / "keepsakes.ini"), QSettings.Format.IniFormat)

    class FullscreenControls(QObject):
        changed = pyqtSignal(bool)

        @pyqtSlot(result=int)
        def readMemoryMask(self):
            settings.sync()
            return sum(1 << i for i in range(6) if settings.contains(f"keepsakes/gift{i + 1}"))

        @pyqtSlot(int)
        def rememberGift(self, index):
            if 0 <= index < 6:
                settings.setValue(f"keepsakes/gift{index + 1}", True)
                settings.sync()

        @pyqtSlot(result=bool)
        def isFullscreen(self):
            return window.isFullScreen()

        @pyqtSlot()
        def exitShow(self):
            window.close()

        @pyqtSlot()
        def toggleFullscreen(self):
            fullscreen = not window.isFullScreen()
            window.setWindowFlag(Qt.WindowType.FramelessWindowHint, fullscreen)
            if fullscreen:
                window.showFullScreen()
            else:
                window.showNormal()
            self.changed.emit(fullscreen)

    page = window.page()
    # Keep the Python page wrapper alive so WebChannel can call its Python slots.
    window._fullscreen_page = page
    channel = QWebChannel(page)
    controls = FullscreenControls(channel)
    channel.registerObject("fullscreenControls", controls)
    page.setWebChannel(channel)

    library = QFile(":/qtwebchannel/qwebchannel.js")
    if not library.open(QIODevice.OpenModeFlag.ReadOnly):
        raise OSError(library.errorString())
    web_channel_source = bytes(library.readAll()).decode("utf-8")
    script = QWebEngineScript()
    script.setName("Christmas Tree Desktop Fullscreen")
    script.setInjectionPoint(QWebEngineScript.InjectionPoint.DocumentCreation)
    script.setWorldId(QWebEngineScript.ScriptWorldId.MainWorld)
    script.setRunsOnSubFrames(False)
    script.setSourceCode(web_channel_source + """
        new QWebChannel(qt.webChannelTransport, ({ objects }) => {
          const controls = objects.fullscreenControls;
          const publish = (fullscreen) => {
            window.christmasDesktop = {
              fullscreen,
              toggleFullscreen: () => controls.toggleFullscreen(),
              exitShow: () => controls.exitShow(),
              readMemoryMask: callback => controls.readMemoryMask(callback),
              rememberGift: index => controls.rememberGift(index),
            };
            window.dispatchEvent(new Event('christmasfullscreenchange'));
          };
          controls.changed.connect(publish);
          controls.isFullscreen(publish);
        });
    """)
    page.scripts().insert(script)


def qt_window(url):
    from PyQt6.QtCore import QEvent, QObject, Qt, QUrl
    from PyQt6.QtWebEngineCore import QWebEngineSettings
    from PyQt6.QtWebEngineWidgets import QWebEngineView
    from PyQt6.QtWidgets import QApplication

    app = QApplication(["ChristmasTree", "--autoplay-policy=no-user-gesture-required"])
    window = QWebEngineView()
    window.settings().setAttribute(QWebEngineSettings.WebAttribute.PlaybackRequiresUserGesture, False)
    window.setWindowTitle("Douyin Particle Christmas Tree")
    window.setWindowFlag(Qt.WindowType.FramelessWindowHint)
    window.resize(1280, 800)
    window.page().setBackgroundColor(Qt.GlobalColor.black)
    bind_fullscreen_controls(window)

    class EscapeHandler(QObject):
        pending = False

        def finish_escape(self, unhandled):
            self.pending = False
            if unhandled is not False:
                window.close()

        def eventFilter(self, watched, event):
            if event.type() == QEvent.Type.KeyPress and event.key() == Qt.Key.Key_Escape:
                if not self.pending and not event.isAutoRepeat():
                    self.pending = True
                    window.page().runJavaScript(
                        "window.dispatchEvent(new Event('christmasdesktopescape', {cancelable: true}))",
                        0, self.finish_escape,
                    )
                return True
            return super().eventFilter(watched, event)

    escape_handler = EscapeHandler(app)
    app.installEventFilter(escape_handler)
    window.load(QUrl(url))
    window.showFullScreen()
    return app.exec()


def run_qt(python, url):
    try:
        result = subprocess.run([str(python), str(ROOT / "main.py"), "--qt-url", url])
    except OSError as error:
        print(f"Could not launch the Qt interpreter: {error}", file=sys.stderr, flush=True)
        return False
    return result.returncode == 0


def install_desktop():
    RUNTIME_DIRECTORY.mkdir(exist_ok=True)
    with (RUNTIME_DIRECTORY / ".install.lock").open("a+b") as lock:
        try:
            if sys.platform == "win32":
                import msvcrt

                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            print("Desktop setup is already running.", flush=True)
            return 1
        return prepare_desktop()


def desktop_python():
    # Use the registered CPython build if Conda's native libraries conflict with Qt.
    if sys.platform == "win32" and (Path(sys.base_prefix) / "conda-meta").is_dir():
        launcher = shutil.which("py")
        if launcher:
            try:
                return subprocess.check_output(
                    [launcher, "-3", "-c", "import sys; assert sys.version_info >= (3, 9); print(sys.executable)"],
                    encoding="utf-8",
                    env={**os.environ, "PYTHONIOENCODING": "utf-8"},
                    stderr=subprocess.DEVNULL,
                    timeout=5,
                ).strip()
            except (OSError, subprocess.SubprocessError):
                pass
    return sys.executable


def prepare_desktop():
    print("Installing PyQt6-WebEngine in the project runtime for fullscreen playback…", flush=True)
    try:
        subprocess.run(
            [desktop_python(), "-m", "venv", str(RUNTIME_DIRECTORY)], check=True, timeout=30
        )
        subprocess.run(
            [
                str(RUNTIME_PYTHON), "-m", "pip", "install", "--disable-pip-version-check",
                "--no-input", "--only-binary=:all:", "--retries", "1", "--timeout", "10",
                "PyQt6==6.10.0", "PyQt6-Qt6==6.10.2",
                "PyQt6-WebEngine==6.10.0", "PyQt6-WebEngine-Qt6==6.10.2",
            ],
            check=True,
            timeout=300,
        )
        subprocess.run(
            [str(RUNTIME_PYTHON), "-c", "from PyQt6.QtWebEngineWidgets import QWebEngineView"],
            check=True,
            timeout=10,
        )
        (RUNTIME_DIRECTORY / ".ready").touch()
    except (OSError, subprocess.SubprocessError) as error:
        print(f"Desktop runtime is unavailable ({error}).", file=sys.stderr, flush=True)
        return 1
    print("Desktop fullscreen runtime ready.", flush=True)
    return 0


def open_desktop(url):
    if (RUNTIME_DIRECTORY / ".ready").is_file():
        return run_qt(RUNTIME_PYTHON, url)

    try:
        version("PyQt6-WebEngine")
    except PackageNotFoundError:
        pass
    else:
        if run_qt(sys.executable, url):
            return True

    try:
        installer = subprocess.Popen([sys.executable, str(ROOT / "main.py"), "--install-desktop"])
        installed = installer.wait(timeout=8) == 0
    except subprocess.TimeoutExpired:
        print("Desktop setup is continuing in this terminal for the next launch.", flush=True)
        return False
    except OSError as error:
        print(f"Could not start desktop setup: {error}", file=sys.stderr, flush=True)
        return False
    return installed and run_qt(RUNTIME_PYTHON, url)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serve-only", action="store_true", help="serve the show without opening a window")
    parser.add_argument("--port", type=int, default=0, help="local port (default: pick an available port)")
    parser.add_argument("--install-desktop", action="store_true", help="prepare the project-local Qt desktop runtime")
    parser.add_argument("--qt-url", help=argparse.SUPPRESS)
    args = parser.parse_args()

    if args.install_desktop:
        return install_desktop()
    if args.qt_url:
        try:
            return qt_window(args.qt_url)
        except (ImportError, OSError) as error:
            print(f"Could not start the Qt window: {error}", file=sys.stderr, flush=True)
            return 1

    try:
        restore_three()
        server = ThreadingHTTPServer(("127.0.0.1", args.port), partial(StaticHandler, directory=ROOT))
    except (OSError, ValueError, OverflowError, KeyError, tarfile.TarError) as error:
        parser.exit(1, f"Could not start the show: {error}\n")

    with server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"Christmas tree show: {url}", flush=True)
        try:
            if args.serve_only:
                server.serve_forever()
            else:
                worker = threading.Thread(target=server.serve_forever, daemon=True)
                worker.start()
                try:
                    if not open_desktop(url):
                        print("Opening the show in your default browser. Press Ctrl+C here to stop it.", flush=True)
                        webbrowser.open(url)
                        while worker.is_alive():
                            worker.join(timeout=0.5)
                finally:
                    server.shutdown()
                    worker.join()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
