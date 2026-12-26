import { defineSite, page, slot, type SiteDefinition } from "./packages/sdk/index.ts";

const site: SiteDefinition = defineSite({
	plugins: ["kinex"],
	routes: {
		"/": page("page-home:Home"),
		"/me": page("page-me:Me"),
		"/posts/[slug]": page("page-post:Post"),
		"/archive": page("page-archive:Archive"),
		"/about": page("page-about:About"),
		"/albums": page("page-albums:Albums"),
		"/albums/[id]": page("page-album-detail:AlbumDetail"),
		"/anime": page("page-anime:Anime"),
		"/categories": page("page-categories:Categories"),
		"/compass": page("page-compass:Compass"),
		"/devices": page("page-devices:Devices"),
		"/friends": page("page-friends:Friends"),
		"/games": page("page-games:Games"),
		"/moments": page("page-moments:Moments"),
		"/projects": page("page-projects:Projects"),
		"/series": page("page-series:Series"),
		"/series/[slug]": page("page-series-detail:SeriesDetail"),
		"/skills": page("page-skills:Skills"),
		"/tags": page("page-tags:Tags"),
		"/timeline": page("page-timeline:Timeline"),
		"/p/[slug]": page("page-page-detail:PageDetail"),
		"/404": page("page-404:NotFound"),
		"/[...permalink]": page("page-permalink:Permalink"),
		"/rss": page("endpoint-rss:Rss"),
		"/rss.xml": page("endpoint-rss:RssXml"),
		"/atom": page("endpoint-atom:Atom"),
		"/atom.xml": page("endpoint-atom:AtomXml"),
		"/llms.txt": page("endpoint-llms:LlmsTxt"),
		"/llms-full.txt": page("endpoint-llms:LlmsFullTxt"),
		"/robots.txt": page("endpoint-robots:RobotsTxt"),
		"/shell-styles/[sheet].css": page("endpoint-shell-styles:ShellStyles"),
		"/widget-data/[name].json": page("endpoint-widget-data:WidgetData"),
	},
	slots: {
		sidebar: [slot("feature-sidebar:Profile")],
	},
});

export default site;
