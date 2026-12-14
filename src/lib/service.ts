export interface Service {
	name: string;
	area: string;
	business: string;
	description: string;
}

export function serviceMetadata(service: Service, url: URL, image: URL) {
	for (const key of ["name", "area", "business", "description"] as const) {
		const value = service[key];
		if (typeof value !== "string" || !value.trim()) {
			throw new TypeError(`Expected non-empty service ${key}`);
		}
	}

	const { name, area, business, description } = service;
	const heading = `${name} in ${area}`;
	const schema = {
		"@context": "https://schema.org",
		"@type": "Service",
		name,
		areaServed: area,
		provider: { "@type": "Organization", name: business },
		description,
		url: url.href,
		image: image.href,
	};

	return {
		heading,
		title: `${heading} | ${business}`,
		// JSON is embedded as raw script text, not HTML-escaped markup.
		jsonLd: JSON.stringify(schema).replaceAll("<", "\\u003c"),
	};
}
