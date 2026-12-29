"""Optional production smoke test. Requires Chromium, Python Playwright, FFmpeg and either eSpeak NG or edge-tts."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright, expect, TimeoutError as PlaywrightTimeout

parser = argparse.ArgumentParser()
parser.add_argument("--url", default="http://127.0.0.1:3000")
parser.add_argument("--browser", default="/usr/bin/chromium")
parser.add_argument("--output", type=Path, default=Path("data/verification"))
parser.add_argument("--render", action="store_true")
parser.add_argument("--edge", action="store_true", help="Send the short Arabic test sentence to Microsoft via edge-tts.")
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.browser)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(35000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    get = page.locator

    def capture(name):
        page.wait_for_timeout(600)
        page.screenshot(path=args.output / (name + ".png"))

    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    def widths(rtl):
        for width, height in [(360, 780), (390, 844), (768, 960), (1024, 768), (1280, 800), (1440, 900)]:
            page.set_viewport_size({"width": width, "height": height})
            page.wait_for_timeout(250)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
            clock, meter = get(".playbar span").bounding_box(), get(".mix").bounding_box()
            assert clock["x"] + clock["width"] <= meter["x"], (width, rtl, clock, meter)
            frame = get(".frame").bounding_box()
            assert frame["width"] > 160 and frame["height"] > 90, frame
            assert not get(".properties").is_visible() if width <= 900 else get(".properties").is_visible()
            if width in [390, 1024]:
                capture(("arabic" if rtl else "english") + str(width))
            print("viewport", width, "RTL" if rtl else "LTR", flush=True)

    try:
        page.goto(args.url, timeout=90000)
        get(".starters button").nth(1).wait_for()
        capture("launcher")
        get(".starters button").nth(1).click()
        get(".wave").first.wait_for()
        get(".frame img").first.wait_for()
        capture("editor")
        get(".mode-switch button").first.click()
        capture("director")
        get(".drawer-head button").click()
        widths(False)
        get(".viewer-head button").first.click()
        page.get_by_label("Duration", exact=True).select_option("4")
        page.get_by_label("Resolution", exact=True).select_option("720p")
        get(".drawer-head button").click()
        click("Add Text")
        expect(get('[data-track="V3"] .segment')).to_have_count(2)
        click("Undo")
        expect(get('[data-track="V3"] .segment')).to_have_count(1)
        click("Redo")
        expect(get('[data-track="V3"] .segment')).to_have_count(2)
        click("Undo")
        click("Effects")
        click("Neon Cyber")
        expect(get(".looks [aria-pressed=true]")).to_have_text("Neon Cyber")
        click("Collapse panel")
        get(".project-name input").fill("ما وراء المدار")
        for i, text in enumerate(["ما وراء المدار", "رحلة عبر النجوم", "نحو آفاق جديدة", "اكتشف المجهول"]):
            get('[data-track="V1"] .segment').nth(i).click()
            get(".properties textarea").fill(text)
            if i < 3:
                page.get_by_label("Graphic",exact=True).select_option(["pop-hook","kinetic-slide","typewriter"][i])
            page.get_by_label("Font", exact=True).select_option("Tajawal" if i % 2 else "Cairo")
        get('[data-track="V3"] .segment').first.click()
        get(".properties textarea").fill("المهمة الأولى")
        get('[data-track="V1"] .segment').first.click()
        get(".language").click()
        expect(get("html")).to_have_attribute("dir", "rtl")
        expect(get(".frame [dir=rtl]").first).to_be_visible()
        assert page.evaluate("document.fonts.check('700 40px Cairo', 'مدار')")
        widths(True)
        get(".toolrail button").first.click()
        capture("arabic")
        get(".toolrail button").nth(4).click()
        services = get(".voice select")
        services.nth(0).select_option("ar")
        services.nth(1).select_option("warm")
        services.nth(2).select_option("edge" if args.edge else "espeak")
        if args.edge:
            services.nth(3).select_option("ar-SA-ZariyahNeural")
        get(".voice .text-btn").last.click()
        assert "ما وراء المدار" in get(".voice textarea").input_value()
        get(".voice textarea").fill("مَرحَباً بِكُم في عالَمِ النُّجوم")
        with page.expect_response(lambda r: r.url.endswith("/api/voiceover") and r.request.method == "POST", timeout=100000) as response:
            get(".voice .action").click()
        assert response.value.status == 201, response.value.text()
        audio = get(".voice audio")
        audio.wait_for()
        audio.evaluate("a=>a.play()")
        page.wait_for_function("document.querySelector('.voice audio').currentTime > .12")
        audio.evaluate("a=>a.pause()")
        print("Real Arabic speech preview", audio.evaluate("a=>a.duration"), flush=True)
        get(".voice .sub-action").click()
        expect(get('[data-track="A1"] .segment')).to_have_count(1)
        get('[data-track="A1"] .wave').wait_for()
        capture("voiceover")
        print("A1 insertion passed", flush=True)
        get(".language").click()
        page.get_by_label("Clip gain",exact=True).fill("-2")
        page.get_by_label("Master volume",exact=True).fill("0.82")
        click("Play Preview")
        page.wait_for_function("Number(document.querySelector('.db-meter').getAttribute('aria-valuenow')) > -50")
        capture("mix")
        click("Mute master")
        page.wait_for_function("document.querySelector('.db-meter').getAttribute('aria-valuenow') === '-60'")
        click("Unmute master")
        page.wait_for_function("Number(document.querySelector('.db-meter').getAttribute('aria-valuenow')) > -50")
        click("Pause Preview")
        expect(get(".db-meter")).to_have_attribute("aria-valuenow", "-60")
        print("Stereo meter detected playback, mute, resume and pause", flush=True)
        if args.render:
            get(".exports .action").click()
            for _ in range(90):
                try:
                    page.wait_for_selector(".exports a, .exports [role=alert]", timeout=10000)
                    break
                except PlaywrightTimeout:
                    print(get(".exports").inner_text().strip(), flush=True)
            assert get(".exports a").count(), get(".exports").inner_text()
            with page.expect_download() as download:
                get(".exports a").click()
            download.value.save_as(args.output / "arabic.mp4")
            print("MP4 saved", flush=True)
        assert not errors, errors
    except Exception:
        print(errors, get("body").inner_text()[:1800], flush=True)
        capture("failure")
        raise
    finally:
        browser.close()
