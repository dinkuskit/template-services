import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { parseHTML } from "linkedom";

import config from "../astro.config.mjs";
import { serviceMetadata } from "../src/lib/service.ts";

const dist = new URL("../dist/", import.meta.url);
const { document } = parseHTML(await readFile(new URL("index.html", dist), "utf8"));

function one(selector) {
	const matches = document.querySelectorAll(selector);
	assert.equal(matches.length, 1, `Expected one ${selector}`);
	return matches[0];
}

function og(key) {
	return one(`head meta[property="og:${key}"]`).getAttribute("content");
}

test("canonical, Open Graph and Service JSON-LD describe the visible page", () => {
	const canonical = new URL("/", config.site).href;
	const heading = one("main h1").textContent;
	const business = one("header strong").textContent;
	const description = one(".hero p").textContent;
	const schema = JSON.parse(one('head script[type="application/ld+json"]').textContent);

	assert.equal(one('head link[rel="canonical"]').getAttribute("href"), canonical);
	assert.equal(one("head title").textContent, `${heading} | ${business}`);
	assert.equal(one('head meta[name="description"]').getAttribute("content"), description);
	assert.equal(og("type"), "website");
	assert.equal(og("title"), document.title);
	assert.equal(og("description"), description);
	assert.equal(og("url"), canonical);
	assert.equal(schema["@context"], "https://schema.org");
	assert.equal(schema["@type"], "Service");
	assert.equal(`${schema.name} in ${schema.areaServed}`, heading);
	assert.deepEqual(schema.provider, { "@type": "Organization", name: business });
	assert.equal(schema.description, description);
	assert.equal(schema.url, canonical);
	assert.equal(schema.image, og("image"));
});

test("the social preview uses the shipped hero image and its alternative text", async () => {
	const hero = one(".hero img");
	const image = new URL(og("image"));
	assert.equal(image.href, new URL(hero.getAttribute("src"), config.site).href);
	assert.equal(image.origin, new URL(config.site).origin);
	assert.ok(hero.getAttribute("alt")?.trim());
	assert.equal(og("image:alt"), hero.getAttribute("alt"));
	const asset = await stat(new URL(`.${image.pathname}`, dist));
	assert.ok(asset.isFile() && asset.size > 0);
});

test("landmarks, headings and labeled links support keyboard navigation", () => {
	assert.equal(document.documentElement.lang, "en");
	one("body > header");
	one("body > footer");
	const main = one("main");
	assert.equal(document.querySelector("a").getAttribute("href"), `#${main.id}`);
	assert.equal(main.getAttribute("tabindex"), "-1");
	one("h1");
	let previous = 0;
	for (const heading of document.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
		const level = Number(heading.localName[1]);
		assert.ok(level <= previous + 1, `Skipped heading level at ${heading.textContent}`);
		assert.ok(heading.textContent.trim());
		previous = level;
	}
	for (const link of document.querySelectorAll("a")) {
		assert.ok(link.textContent.trim());
		const href = link.getAttribute("href");
		assert.ok(href);
		if (href.startsWith("#")) one(href);
	}
	const contact = one('footer a[href^="mailto:"]');
	assert.equal(contact.getAttribute("href"), `mailto:${contact.textContent}`);
});

const service = {
	name: "Inspection",
	area: "Salem",
	business: "A & B",
	description: "Roof </script> check",
};
const url = new URL("https://example.org/inspection/");
const image = new URL("/house.png", url);

test("JSON-LD round-trips text without closing the script element", () => {
	const { jsonLd } = serviceMetadata(service, url, image);
	assert.doesNotMatch(jsonLd, /</);
	assert.equal(JSON.parse(jsonLd).description, service.description);
});

test("missing, blank and non-string service fields fail before publishing", () => {
	for (const field of Object.keys(service)) {
		for (const value of [undefined, "  ", 42]) {
			assert.throws(() => serviceMetadata({ ...service, [field]: value }, url, image), TypeError);
		}
	}
});
