#!/usr/bin/env python3
"""Captura o mesmo cenário em duas revisões reais do Connect-Struct."""

import argparse
import json
import os
import signal
import socket
import subprocess
import tempfile
import time
from contextlib import contextmanager
from importlib.metadata import version
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
VIEWPORT = {"width": 1360, "height": 900}
DEFAULT_SCENARIOS = ("montagem", "verificacoes", "memorial", "mef")


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def open_example(page, bolts=3):
    button(page, "Biblioteca").click()
    label = "Abrir exemplo da p. 96 · 3 parafusos" if bolts == 3 else "Abrir variante da p. 101 · 2 parafusos"
    button(page, label).click()


def run_checks(page):
    button(page, "Verificações").click()
    button(page, "Verificar todas as combinações").click()


def prepare(page, scenario):
    open_example(page, bolts=2 if scenario == "resumo-ligacao" else 3)
    if scenario == "montagem":
        return
    if scenario == "esforcos-invalidos":
        button(page, "Esforços").click()
        page.get_by_label("Vz [kN]", exact=True).fill("-1000001")
        page.get_by_label("My [kN·m]", exact=True).fill("")
    elif scenario == "salvamento-sem-identificacao":
        button(page, "Esforços").click()
        page.get_by_label("Identificação").fill("")
        button(page, "Salvar JSON").click()
    elif scenario in ("deslocamento-vertical", "raio-raiz"):
        page.locator(".part-select").get_by_role("button", name="Viga", exact=True).click()
        if scenario == "deslocamento-vertical":
            page.get_by_label("Deslocamento vertical z [mm]", exact=True).fill("500")
        else:
            page.get_by_label("Raio da raiz confirmado [mm]", exact=True).fill("48")
    elif scenario in ("dominio-mef", "mef"):
        if scenario == "dominio-mef":
            page.get_by_label("Largura da chapa [mm]", exact=True).fill("410")
        button(page, "MEF").click()
    elif scenario == "resumo-ligacao":
        button(page, "Esforços").click()
        button(page, "Adicionar combinação").click()
        page.get_by_label("Identificação").fill("Axial simultâneo")
        page.get_by_label("N [kN]", exact=True).fill("10")
        page.get_by_label("Vz [kN]", exact=True).fill("-10")
        run_checks(page)
        page.get_by_role("combobox").select_option("0")
    elif scenario in ("verificacoes", "memorial"):
        run_checks(page)
        if scenario == "memorial":
            button(page, "Memorial").click()
            page.emulate_media(media="print")


SCENARIOS = DEFAULT_SCENARIOS + (
    "esforcos-invalidos", "deslocamento-vertical", "raio-raiz", "dominio-mef", "resumo-ligacao", "salvamento-sem-identificacao",
)


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


@contextmanager
def serve_revision(revision, path):
    git("worktree", "add", "--detach", str(path), revision)
    try:
        subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=path, check=True)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        url = f"http://127.0.0.1:{port}/"
        cmd = ["npm", "run", "dev", "--", "--host", "127.0.0.1", "--port", str(port), "--strictPort"]
        with tempfile.TemporaryFile(mode="w+") as log:
            with subprocess.Popen(cmd, cwd=path, stdout=log, stderr=subprocess.STDOUT, start_new_session=True) as server:
                try:
                    for _ in range(100):
                        if server.poll() is not None:
                            break
                        try:
                            with urlopen(url, timeout=1) as response:
                                if response.status == 200:
                                    break
                        except (TimeoutError, URLError):
                            time.sleep(0.2)
                    else:
                        raise RuntimeError(f"O servidor da revisão {revision} não respondeu.")
                    if server.poll() is not None:
                        log.seek(0)
                        raise RuntimeError(log.read())
                    yield url
                finally:
                    if server.poll() is None:
                        os.killpg(server.pid, signal.SIGTERM)
    finally:
        git("worktree", "remove", "--force", str(path))


def capture(browser, url, scenario, output):
    page = browser.new_page(viewport=VIEWPORT, device_scale_factor=1, locale="pt-BR", timezone_id="UTC", color_scheme="light")
    try:
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url, wait_until="networkidle")
        prepare(page, scenario)
        page.mouse.move(2, 2)
        page.evaluate("""async () => {
          await document.fonts.ready;
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }""")
        page.screenshot(path=output, full_page=True, animations="disabled", caret="hide")
        if errors:
            raise RuntimeError(f"{scenario}: " + "\n".join(errors))
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--antes", required=True, help="Commit ou ref da versão anterior.")
    parser.add_argument("--depois", required=True, help="Commit ou ref da versão posterior.")
    parser.add_argument("--cenario", action="append", choices=SCENARIOS, help="Repita para capturar mais de um cenário.")
    parser.add_argument("--saida", required=True, type=Path, help="Diretório novo ou vazio para as imagens.")
    parser.add_argument("--chromium", help="Binário alternativo ao Chromium do Playwright.")
    args = parser.parse_args()
    scenarios = tuple(dict.fromkeys(args.cenario or DEFAULT_SCENARIOS))
    revisions = {name: git("rev-parse", "--verify", "--end-of-options", f"{ref}^{{commit}}") for name, ref in (
        ("antes", args.antes), ("depois", args.depois),
    )}
    output_dir = args.saida.resolve()
    if output_dir.exists() and any(output_dir.iterdir()):
        parser.error("a pasta de saída precisa estar vazia")

    with tempfile.TemporaryDirectory(prefix="connect-struct-renders-") as temp, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium, args=[
            "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
        ])
        try:
            for name, revision in revisions.items():
                with serve_revision(revision, Path(temp) / name) as url:
                    for scenario in scenarios:
                        folder = output_dir / scenario
                        folder.mkdir(parents=True, exist_ok=True)
                        capture(browser, url, scenario, folder / f"{name}.png")
            for scenario in scenarios:
                metadata = {
                    "cenario": scenario, "revisoes": revisions, "viewport_css_px": VIEWPORT,
                    "escala_de_pixels": 1, "idioma": "pt-BR", "fuso": "UTC", "chromium": browser.version,
                    "playwright": version("playwright"),
                }
                (output_dir / scenario / "captura.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        finally:
            browser.close()


if __name__ == "__main__":
    main()
