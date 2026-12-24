import { defineSite, page, slot } from "./packages/sdk/src/index.ts";

export default defineSite({
	plugins: ["theme-demo"],
	routes: {
		"/": page("theme-demo:Home"),
		"/posts/[slug]": page("theme-demo:Post"),
	},
	slots: {
		sidebar: [slot("theme-demo:Profile")],
	},
	contentPages: { prefix: "/p" },
});
