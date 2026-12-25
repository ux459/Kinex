import { defineSite, page, slot } from "./packages/sdk/src/index.ts";

export default defineSite({
	plugins: ["theme-shirone"],
	routes: {
		"/": page("theme-shirone:Home"),
		"/me": page("theme-shirone:Me"),
		"/posts/[slug]": page("theme-shirone:Post"),
		"/archive": page("theme-shirone:Archive"),
		"/about": page("theme-shirone:About"),
		"/albums": page("theme-shirone:Albums"),
		"/anime": page("theme-shirone:Anime"),
		"/categories": page("theme-shirone:Categories"),
		"/compass": page("theme-shirone:Compass"),
		"/devices": page("theme-shirone:Devices"),
		"/friends": page("theme-shirone:Friends"),
		"/games": page("theme-shirone:Games"),
		"/moments": page("theme-shirone:Moments"),
		"/projects": page("theme-shirone:Projects"),
		"/series": page("theme-shirone:Series"),
		"/series/[slug]": page("theme-shirone:SeriesDetail"),
		"/skills": page("theme-shirone:Skills"),
		"/tags": page("theme-shirone:Tags"),
		"/timeline": page("theme-shirone:Timeline"),
		"/p/[slug]": page("theme-shirone:PageDetail"),
	},
	slots: {
		sidebar: [slot("theme-shirone:Profile")],
	},
});
