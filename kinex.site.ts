import { defineSite, page, slot } from "./packages/sdk/src/index.ts";

export default defineSite({
	plugins: ["kinex"],
	routes: {
		"/": page("kinex:Home"),
		"/me": page("kinex:Me"),
		"/posts/[slug]": page("kinex:Post"),
		"/archive": page("kinex:Archive"),
		"/about": page("kinex:About"),
		"/albums": page("kinex:Albums"),
		"/anime": page("kinex:Anime"),
		"/categories": page("kinex:Categories"),
		"/compass": page("kinex:Compass"),
		"/devices": page("kinex:Devices"),
		"/friends": page("kinex:Friends"),
		"/games": page("kinex:Games"),
		"/moments": page("kinex:Moments"),
		"/projects": page("kinex:Projects"),
		"/series": page("kinex:Series"),
		"/series/[slug]": page("kinex:SeriesDetail"),
		"/skills": page("kinex:Skills"),
		"/tags": page("kinex:Tags"),
		"/timeline": page("kinex:Timeline"),
		"/p/[slug]": page("kinex:PageDetail"),
	},
	slots: {
		sidebar: [slot("kinex:Profile")],
	},
});
