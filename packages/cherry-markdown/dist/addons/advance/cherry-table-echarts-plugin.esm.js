// src/utils/toolkit/isPlainObject.js
function e(e) {
	if (typeof e != "object" || !e) return !1;
	let t = Object.getPrototypeOf(e);
	return t === Object.prototype || t === null;
}
// src/utils/toolkit/mergeWith.js
function t(n, r, i) {
	if (typeof r != "object" || !r) return;
	let a = Object.keys(r);
	for (let o = 0; o < a.length; o++) {
		let s = a[o], c = r[s], l = n[s];
		if (i) {
			let e = i(l, c, s, n, r);
			if (e !== void 0) {
				n[s] = e;
				continue;
			}
		}
		c !== void 0 && (e(l) && e(c) || Array.isArray(l) && Array.isArray(c) ? t(l, c, i) : n[s] = c);
	}
}
function n(e, ...n) {
	let r;
	typeof n[n.length - 1] == "function" && (r = n.pop());
	for (let i = 0; i < n.length; i++) {
		let a = n[i];
		typeof a == "object" && a && t(e, a, r);
	}
	return e;
}
// src/Logger.js
var r = new Proxy({}, { get(e, t, n) {
	return () => {};
} });
// src/utils/env.js
function i() {
	return typeof window == "object";
}
// src/utils/external.js
function a(e, t) {
	if (t !== void 0) return t;
	if (i()) return window[e];
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/typeof.js
function o(e) {
	"@babel/helpers - typeof";
	return o = typeof Symbol == "function" && typeof Symbol.iterator == "symbol" ? function(e) {
		return typeof e;
	} : function(e) {
		return e && typeof Symbol == "function" && e.constructor === Symbol && e !== Symbol.prototype ? "symbol" : typeof e;
	}, o(e);
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/toPrimitive.js
function s(e, t) {
	if (o(e) != "object" || !e) return e;
	var n = e[Symbol.toPrimitive];
	if (n !== void 0) {
		var r = n.call(e, t || "default");
		if (o(r) != "object") return r;
		throw TypeError("@@toPrimitive must return a primitive value.");
	}
	return (t === "string" ? String : Number)(e);
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/toPropertyKey.js
function c(e) {
	var t = s(e, "string");
	return o(t) == "symbol" ? t : t + "";
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/defineProperty.js
function l(e, t, n) {
	return (t = c(t)) in e ? Object.defineProperty(e, t, {
		value: n,
		enumerable: !0,
		configurable: !0,
		writable: !0
	}) : e[t] = n, e;
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/objectSpread2.js
function u(e, t) {
	var n = Object.keys(e);
	if (Object.getOwnPropertySymbols) {
		var r = Object.getOwnPropertySymbols(e);
		t && (r = r.filter(function(t) {
			return Object.getOwnPropertyDescriptor(e, t).enumerable;
		})), n.push.apply(n, r);
	}
	return n;
}
function d(e) {
	for (var t = 1; t < arguments.length; t++) {
		var n = arguments[t] == null ? {} : arguments[t];
		t % 2 ? u(Object(n), !0).forEach(function(t) {
			l(e, t, n[t]);
		}) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(n)) : u(Object(n)).forEach(function(t) {
			Object.defineProperty(e, t, Object.getOwnPropertyDescriptor(n, t));
		});
	}
	return e;
}
// src/utils/sanitize.js
var f = {
	"<": "&lt;",
	">": "&gt;",
	"&": "&amp;",
	"\"": "&quot;",
	"'": "&#x27;"
}, p = d(d(d(d(d(d({}, {
	34: "&quot;",
	38: "&amp;",
	39: "&apos;",
	60: "&lt;",
	62: "&gt;"
}), {
	192: "&Agrave;",
	193: "&Aacute;",
	194: "&Acirc;",
	195: "&Atilde;",
	196: "&Auml;",
	197: "&Aring;",
	198: "&AElig;",
	199: "&Ccedil;",
	200: "&Egrave;",
	201: "&Eacute;",
	202: "&Ecirc;",
	203: "&Euml;",
	204: "&Igrave;",
	205: "&Iacute;",
	206: "&Icirc;",
	207: "&Iuml;",
	208: "&ETH;",
	209: "&Ntilde;",
	210: "&Ograve;",
	211: "&Oacute;",
	212: "&Ocirc;",
	213: "&Otilde;",
	214: "&Ouml;",
	216: "&Oslash;",
	217: "&Ugrave;",
	218: "&Uacute;",
	219: "&Ucirc;",
	220: "&Uuml;",
	221: "&Yacute;",
	222: "&THORN;",
	223: "&szlig;",
	224: "&agrave;",
	225: "&aacute;",
	226: "&acirc;",
	227: "&atilde;",
	228: "&auml;",
	229: "&aring;",
	230: "&aelig;",
	231: "&ccedil;",
	232: "&egrave;",
	233: "&eacute;",
	234: "&ecirc;",
	235: "&euml;",
	236: "&igrave;",
	237: "&iacute;",
	238: "&icirc;",
	239: "&iuml;",
	240: "&eth;",
	241: "&ntilde;",
	242: "&ograve;",
	243: "&oacute;",
	244: "&ocirc;",
	245: "&otilde;",
	246: "&ouml;",
	248: "&oslash;",
	249: "&ugrave;",
	250: "&uacute;",
	251: "&ucirc;",
	252: "&uuml;",
	253: "&yacute;",
	254: "&thorn;",
	255: "&yuml;"
}), {
	160: "&nbsp;",
	161: "&iexcl;",
	162: "&cent;",
	163: "&pound;",
	164: "&curren;",
	165: "&yen;",
	166: "&brvbar;",
	167: "&sect;",
	168: "&uml;",
	169: "&copy;",
	170: "&ordf;",
	171: "&laquo;",
	172: "&not;",
	173: "&shy;",
	174: "&reg;",
	175: "&macr;",
	176: "&deg;",
	177: "&plusmn;",
	178: "&sup2;",
	179: "&sup3;",
	180: "&acute;",
	181: "&micro;",
	182: "&para;",
	184: "&cedil;",
	185: "&sup1;",
	186: "&ordm;",
	187: "&raquo;",
	188: "&frac14;",
	189: "&frac12;",
	190: "&frac34;",
	191: "&iquest;",
	215: "&times;",
	247: "&divide;"
}), {
	8704: "&forall;",
	8706: "&part;",
	8707: "&exist;",
	8709: "&empty;",
	8711: "&nabla;",
	8712: "&isin;",
	8713: "&notin;",
	8715: "&ni;",
	8719: "&prod;",
	8721: "&sum;",
	8722: "&minus;",
	8727: "&lowast;",
	8730: "&radic;",
	8733: "&prop;",
	8734: "&infin;",
	8736: "&ang;",
	8743: "&and;",
	8744: "&or;",
	8745: "&cap;",
	8746: "&cup;",
	8747: "&int;",
	8756: "&there4;",
	8764: "&sim;",
	8773: "&cong;",
	8776: "&asymp;",
	8800: "&ne;",
	8801: "&equiv;",
	8804: "&le;",
	8805: "&ge;",
	8834: "&sub;",
	8835: "&sup;",
	8836: "&nsub;",
	8838: "&sube;",
	8839: "&supe;",
	8853: "&oplus;",
	8855: "&otimes;",
	8869: "&perp;",
	8901: "&sdot;"
}), {
	913: "&Alpha;",
	914: "&Beta;",
	915: "&Gamma;",
	916: "&Delta;",
	917: "&Epsilon;",
	918: "&Zeta;",
	919: "&Eta;",
	920: "&Theta;",
	921: "&Iota;",
	922: "&Kappa;",
	923: "&Lambda;",
	924: "&Mu;",
	925: "&Nu;",
	926: "&Xi;",
	927: "&Omicron;",
	928: "&Pi;",
	929: "&Rho;",
	931: "&Sigma;",
	932: "&Tau;",
	933: "&Upsilon;",
	934: "&Phi;",
	935: "&Chi;",
	936: "&Psi;",
	937: "&Omega;",
	945: "&alpha;",
	946: "&beta;",
	947: "&gamma;",
	948: "&delta;",
	949: "&epsilon;",
	950: "&zeta;",
	951: "&eta;",
	952: "&theta;",
	953: "&iota;",
	954: "&kappa;",
	955: "&lambda;",
	956: "&mu;",
	957: "&nu;",
	958: "&xi;",
	959: "&omicron;",
	960: "&pi;",
	961: "&rho;",
	962: "&sigmaf;",
	963: "&sigma;",
	964: "&tau;",
	965: "&upsilon;",
	966: "&phi;",
	967: "&chi;",
	968: "&psi;",
	969: "&omega;",
	977: "&thetasym;",
	978: "&upsih;",
	982: "&piv;"
}), {
	338: "&OElig;",
	339: "&oelig;",
	352: "&Scaron;",
	353: "&scaron;",
	376: "&Yuml;",
	402: "&fnof;",
	710: "&circ;",
	732: "&tilde;",
	8194: "&ensp;",
	8195: "&emsp;",
	8201: "&thinsp;",
	8204: "&zwnj;",
	8205: "&zwj;",
	8206: "&lrm;",
	8207: "&rlm;",
	8211: "&ndash;",
	8212: "&mdash;",
	8216: "&lsquo;",
	8217: "&rsquo;",
	8218: "&sbquo;",
	8220: "&ldquo;",
	8221: "&rdquo;",
	8222: "&bdquo;",
	8224: "&dagger;",
	8225: "&Dagger;",
	8226: "&bull;",
	8230: "&hellip;",
	8240: "&permil;",
	8242: "&prime;",
	8243: "&Prime;",
	8249: "&lsaquo;",
	8250: "&rsaquo;",
	8254: "&oline;",
	8364: "&euro;",
	8482: "&trade;",
	8592: "&larr;",
	8593: "&uarr;",
	8594: "&rarr;",
	8595: "&darr;",
	8596: "&harr;",
	8629: "&crarr;",
	8968: "&lceil;",
	8969: "&rceil;",
	8970: "&lfloor;",
	8971: "&rfloor;",
	9674: "&loz;",
	9824: "&spades;",
	9827: "&clubs;",
	9829: "&hearts;",
	9830: "&diams;"
});
Object.keys(p).map((e) => p[e].replace(/^&(\w+);$/g, (e, t) => t.toLowerCase()));
var m = "h1|h2|h3|h4|h5|h6|ul|ol|li|dd|dl|dt|table|thead|tbody|tfoot|col|colgroup|th|td|tr|div|article|section|footer|aside|details|summary|code|audio|video|canvas|figure|address|center|cite|p|pre|blockquote|marquee|caption|figcaption|track|source|output|svg";
RegExp(`^(${m}|span|a|link|b|s|i|del|u|em|strong|sup|sub|kbd|nav|font|bdi|samp|map|area|small|time|bdo|var|wbr|meter|dfn|ruby|rt|rp|mark|q|progress|input|textarea|select|ins|br|img|hr)( |$|/)`, "i"), RegExp(`<(${m})[^>]*>`, "i");
function h(e, t) {
	return typeof e == "string" ? t ? e.replace(/[<>&]/g, (e) => f[e] || e) : e.replace(/[<>&"']/g, (e) => f[e] || e) : "";
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/objectWithoutPropertiesLoose.js
function g(e, t) {
	if (e == null) return {};
	var n = {};
	for (var r in e) if ({}.hasOwnProperty.call(e, r)) {
		if (t.includes(r)) continue;
		n[r] = e[r];
	}
	return n;
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/objectWithoutProperties.js
function _(e, t) {
	if (e == null) return {};
	var n, r, i = g(e, t);
	if (Object.getOwnPropertySymbols) {
		var a = Object.getOwnPropertySymbols(e);
		for (r = 0; r < a.length; r++) n = a[r], t.includes(n) || {}.propertyIsEnumerable.call(e, n) && (i[n] = e[n]);
	}
	return i;
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/asyncToGenerator.js
function v(e, t, n, r, i, a, o) {
	try {
		var s = e[a](o), c = s.value;
	} catch (e) {
		n(e);
		return;
	}
	s.done ? t(c) : Promise.resolve(c).then(r, i);
}
function y(e) {
	return function() {
		var t = this, n = arguments;
		return new Promise(function(r, i) {
			var a = e.apply(t, n);
			function o(e) {
				v(a, r, i, o, s, "next", e);
			}
			function s(e) {
				v(a, r, i, o, s, "throw", e);
			}
			o(void 0);
		});
	};
}
// src/addons/advance/cherry-table-echarts-plugin.js
var b = [
	"echarts",
	"cherryOptions",
	"cherry"
], x = (e) => h(String(e)), S = {
	color: {
		tooltipTextLight: "#333",
		tooltipTextDark: "#ddd",
		emphasis: "#ff6b6b",
		error: "#ff4d4f"
	},
	shadow: {
		color: "rgba(0, 0, 0, 0.5)",
		blur: 10
	},
	fontSize: {
		base: 12,
		small: 10,
		title: 16
	}
}, C = {
	renderer: "svg",
	width: 500,
	height: 300
}, w = class e {
	static install(t, ...a) {
		i() ? n(t, { engine: { syntax: { table: {
			enableChart: !0,
			chartRenderEngine: e,
			externals: ["echarts"]
		} } } }) : (r.warn("echarts-table-engine only works in browser."), n(t, { engine: { syntax: { table: { enableChart: !1 } } } }));
	}
	constructor(e = {}) {
		let { echarts: t, cherryOptions: n, cherry: r } = e, i = _(e, b), o = a("echarts"), s = t || o;
		s ? (this.options = d(d({}, C), i || {}), this.echartsRef = s, this.dom = null, this.cherryOptions = n, this.cherry = r, this.instances = /* @__PURE__ */ new Set(), this.themeObservers = /* @__PURE__ */ new Map(), this.themeRuntime = null, this.themeCache = /* @__PURE__ */ new Map(), this.exportObservers = /* @__PURE__ */ new Map(), this.$enableLocaleObserver()) : (console.warn("table-echarts-plugin[init]: Package echarts not found."), this.echartsRef = !1);
	}
	isValid() {
		return !!this.echartsRef;
	}
	$palette(e = "default") {
		let t = [];
		switch (e) {
			case "radar":
				t = [
					"rgba(114, 172, 209, 0.2)",
					"rgba(114, 172, 209, 0.4)",
					"rgba(114, 172, 209, 0.6)",
					"rgba(114, 172, 209, 0.8)",
					"rgba(114, 172, 209, 1)"
				];
				break;
			case "heatmap":
				t = [
					"#313695",
					"#4575b4",
					"#74add1",
					"#abd9e9",
					"#e0f3f8",
					"#ffffcc",
					"#fee090",
					"#fdae61",
					"#f46d43",
					"#d73027",
					"#a50026"
				];
				break;
			case "sankey":
				t = [
					"#5070dd",
					"#b6d634",
					"#505372",
					"#ff994d",
					"#0ca8df",
					"#ffd10a",
					"#fb628b",
					"#785db0",
					"#3fbe95"
				];
				break;
			case "map":
				t = ["#e0ffff", "#006edd"];
				break;
			default: t = [
				"#5470c6",
				"#91cc75",
				"#fac858",
				"#ee6666",
				"#73c0de",
				"#3ba272",
				"#fc8452",
				"#9a60b4",
				"#ea7ccc"
			];
		}
		return t;
	}
	$grid(e = {}) {
		return d({
			containLabel: !0,
			left: "8%",
			right: "8%",
			bottom: "8%",
			top: "12%"
		}, e);
	}
	$axis(e = "value", t = {}) {
		return d({
			type: e,
			axisLine: { lineStyle: { color: this.$theme().color.text } },
			axisLabel: {
				color: this.$theme().color.text,
				fontSize: this.$theme().fontSize.base
			},
			splitLine: { lineStyle: {
				color: this.$theme().color.lineSplit,
				type: "dashed"
			} }
		}, t);
	}
	$dataZoom(e = !0, t = {}) {
		let n = [{
			type: "inside",
			xAxisIndex: [0],
			start: 0,
			end: 100
		}];
		return e && n.push({
			type: "slider",
			xAxisIndex: [0],
			bottom: "2%",
			start: 0,
			end: 100,
			height: 20
		}), n.map((e) => d(d({}, e), t));
	}
	$num(e) {
		let t = parseFloat(String(e == null ? "" : e).replace(RegExp("[,\\p{Sc}]", "gu"), ""));
		return Number.isFinite(t) ? t : 0;
	}
	$baseSeries(e, t = {}) {
		let n = {
			animation: !0,
			animationDuration: 1e3,
			animationEasing: "elasticOut",
			animationDelay(e) {
				return e * 10;
			}
		}, r = {
			data: [],
			emphasis: {
				focus: "series",
				itemStyle: {
					shadowBlur: this.$theme().shadow.blur,
					shadowOffsetX: 0,
					shadowColor: this.$theme().shadow.color
				}
			}
		}, i = {
			bar: {
				type: "bar",
				label: {
					show: !1,
					position: "top",
					formatter: "{c}"
				}
			},
			line: {
				type: "line",
				symbol: "circle",
				symbolSize: 8,
				lineStyle: {
					width: 3,
					cap: "round",
					join: "round"
				},
				itemStyle: {
					borderWidth: 2,
					borderColor: "#fff"
				},
				smooth: .3,
				markPoint: { data: [{
					type: "max",
					name: this.cherry.locale.maxValue
				}, {
					type: "min",
					name: this.cherry.locale.minValue
				}] },
				emphasis: {
					focus: "series",
					lineStyle: { width: 5 },
					itemStyle: { borderWidth: 3 }
				}
			},
			scatter: { type: "scatter" },
			radar: { type: "radar" },
			heatmap: { type: "heatmap" },
			pie: { type: "pie" },
			sankey: { type: "sankey" }
		};
		return d(d(d(d({}, r), i[e]), n), t);
	}
	$dot(e) {
		return `<span style="display:inline-block;margin-right:5px;border-radius:10px;width:10px;height:10px;background-color:${e};"></span>`;
	}
	$tagEchartsSvg(e) {
		let t = e && e.querySelector && e.querySelector("svg");
		t && t.classList.add("echarts-svg");
	}
	cleanupInvalidInstances() {
		let e = [];
		this.instances.forEach((t) => {
			if (t.isDisposed && t.isDisposed()) {
				e.push(t);
				return;
			}
			let n = t.getDom && t.getDom();
			n && n.isConnected || e.push(t);
		}), e.forEach((e) => {
			e.isDisposed() || e.dispose(), this.instances.delete(e);
		}), e.length > 0 && r.info(`Cleaned up ${e.length} invalid chart instances`);
	}
	destroyChart(e) {
		let t = null, n = null;
		e && typeof e.getDom == "function" ? (n = e, t = n.getDom && n.getDom()) : e instanceof Element && (t = e, n = this.echartsRef.getInstanceByDom(t)), n && !n.isDisposed() && n.dispose(), n && this.instances.delete(n), !n && t && this.cleanupInvalidInstances();
	}
	createChart(e, t = {}, n) {
		if (!e) return null;
		let r = this.echartsRef.getInstanceByDom(e);
		return r || (r = this.echartsRef.init(e, null, this.options)), t && Object.keys(t).length && r.setOption(t, !0), this.instances.add(r), this.$tagEchartsSvg(e), this.$enableThemeObserver(e), this.$enableExportObserver(e), (n === "heatmap" || n === "pie") && this.addClickHighlightEffect(r, n), r;
	}
	$readCssVar(e, t, n) {
		try {
			return getComputedStyle(e).getPropertyValue(t).trim() || n;
		} catch (e) {
			return n;
		}
	}
	$extractThemeNameFromClassList(e) {
		try {
			let t = Array.from(e || []).find((e) => e.startsWith("theme__"));
			return t ? t.replace("theme__", "") : "default";
		} catch (e) {
			return "default";
		}
	}
	$themeCacheKey(e) {
		let t = e || this.$getCherryRoot() || document.body;
		return this.$extractThemeNameFromClassList(t && t.classList || []);
	}
	$buildEchartsThemeFromCss(e) {
		let t = e || this.$getCherryRoot(), r = this.$themeCacheKey(t);
		if (this.themeCache.has(r)) {
			let e = this.themeCache.get(r);
			this.themeRuntime = e.runtime;
			return;
		}
		let i = this.$readCssVar(t, "--primary-color", S.color.primary), a = this.$readCssVar(t, "--base-previewer-bg", this.$readCssVar(t, "--base-editor-bg", "transparent")), o = this.$readCssVar(t, "--base-font-color", S.color.text), s = this.$readCssVar(t, "--md-table-border", S.color.border), c = this.$readCssVar(t, "--md-hr-border", S.color.border), l = (() => {
			let e = String(a || "").toLowerCase();
			return e.includes("#0") || e.includes("#1") || e.includes("#2") || e.includes("#3");
		})(), u = {
			color: {
				primary: i,
				border: s,
				borderHover: s,
				text: o,
				tooltipText: l ? S.color.tooltipTextDark : S.color.tooltipTextLight,
				lineSplit: c,
				backgroundColor: a,
				tooltipBg: l ? a : "white",
				emphasis: S.color.emphasis
			},
			shadow: d({}, S.shadow),
			fontSize: d({}, S.fontSize)
		};
		n(u, S), this.themeRuntime = u, this.themeCache.set(r, { runtime: u });
	}
	$theme() {
		return this.themeRuntime;
	}
	$getCherryRoot(e = null) {
		if (e) {
			let t = e.closest(".cherry") || e.closest(".cherry-markdown");
			if (t) return t;
		}
		return document.querySelector(".cherry") || document.querySelector(".cherry-markdown") || document.body;
	}
	$enableThemeObserver(e) {
		let t = this.$getCherryRoot(e);
		if (!t || this.themeObservers.has(t)) return;
		let n = new MutationObserver(() => {
			this.$buildEchartsThemeFromCss(t), Array.from(this.instances).forEach((e) => {
				this.$applyThemeOnly(e);
			});
		});
		n.observe(t, {
			attributes: !0,
			attributeFilter: ["class"]
		}), this.themeObservers.set(t, n);
	}
	$setInstanceTheme(e) {
		if (!e || typeof e.getDom != "function") return;
		let t = e.getDom();
		if (!t) return;
		let n = this.$chartOptionsFromDataset(t) || {};
		e.setOption(n, !1, !0), this.$tagEchartsSvg(t);
	}
	$applyThemeOnly(e) {
		if (!e || typeof e.getDom != "function" || e.isDisposed && e.isDisposed()) return;
		let t = e.getDom();
		if (!t || !t.isConnected) return;
		let n = this.$theme();
		if (!n) return;
		let i = e.getOption ? e.getOption() : null;
		if (!i) return;
		let a = this.$buildThemeOnlyOption(i, n);
		try {
			e.setOption(a, !1, !0), this.$tagEchartsSvg(t);
		} catch (e) {
			r.warn("apply theme-only option failed:", e);
		}
	}
	$buildThemeOnlyOption(e, t) {
		let { color: n, fontSize: r } = t, i = (e) => Array.isArray(e) ? e : e ? [e] : [], a = {
			backgroundColor: n.backgroundColor,
			textStyle: { color: n.text }
		}, o = i(e.title);
		o.length && (a.title = o.map(() => ({
			textStyle: { color: n.tooltipText },
			subtextStyle: { color: n.text }
		}))), e.tooltip && (a.tooltip = {
			backgroundColor: n.tooltipBg,
			borderColor: n.border,
			textStyle: {
				color: n.tooltipText,
				fontSize: r.base
			}
		});
		let s = i(e.legend);
		s.length && (a.legend = s.map(() => ({
			textStyle: {
				color: n.text,
				fontSize: r.base
			},
			selectorLabel: {
				color: n.text,
				borderColor: n.border
			}
		})));
		let c = i(e.toolbox);
		c.length && (a.toolbox = c.map(() => ({
			iconStyle: { borderColor: n.border },
			emphasis: { iconStyle: { borderColor: n.borderHover } }
		})));
		let l = (e) => e.map(() => ({
			axisLine: { lineStyle: { color: n.text } },
			axisLabel: {
				color: n.text,
				fontSize: r.base
			},
			splitLine: { lineStyle: {
				color: n.lineSplit,
				type: "dashed"
			} },
			nameTextStyle: { color: n.text }
		})), u = i(e.xAxis);
		u.length && (a.xAxis = l(u));
		let d = i(e.yAxis);
		d.length && (a.yAxis = l(d));
		let f = i(e.visualMap);
		f.length && (a.visualMap = f.map(() => ({ textStyle: {
			color: n.text,
			fontSize: r.base
		} })));
		let p = i(e.radar);
		p.length && (a.radar = p.map(() => ({ axisName: { color: n.text } })));
		let m = i(e.series);
		return m.length && (a.series = m.map((e) => {
			let i = e && e.type, a = {
				label: { color: n.text },
				itemStyle: { shadowColor: t.shadow.color },
				emphasis: { itemStyle: {
					shadowColor: t.shadow.color,
					borderColor: n.emphasis
				} }
			};
			return i === "line" && (a.itemStyle.borderColor = "#fff"), i === "sankey" && (a.label = {
				color: n.text,
				fontSize: r.base
			}), a;
		})), a;
	}
	$generateChartOptions(e, t, n) {
		let r = {
			bar: k,
			line: O,
			radar: A,
			map: R,
			heatmap: j,
			pie: M,
			scatter: N,
			sankey: P
		}[e];
		return n.engine = this, r ? V(r, t, n) : {};
	}
	$chartOptionsFromDataset(e) {
		let t = e.getAttribute("data-chart-type"), n = e.getAttribute("data-table-data"), r = e.getAttribute("data-chart-options"), i = e.getAttribute("id"), a = null, o = {};
		try {
			a = n ? JSON.parse(n) : null;
		} catch (e) {
			a = null;
		}
		try {
			o = r ? JSON.parse(r) : {};
		} catch (e) {
			o = { chartId: i };
		}
		return !t || !a ? {} : (o.chartId = i, this.$generateChartOptions(t, a, o));
	}
	$rehydrateChartsForContainers(e, t) {
		e.forEach((e) => {
			if (!(e instanceof Element) || !e.isConnected) return;
			let t = e.getAttribute("data-chart-type"), n = this.$chartOptionsFromDataset(e);
			try {
				this.destroyChart(e), this.createChart(e, n, t);
			} catch (e) {
				r.warn("rehydrate (partial) chart failed:", e);
			}
		});
	}
	$rebuildAllCharts(e) {
		if (e) try {
			let t = /* @__PURE__ */ new Set(), n = e.querySelectorAll(".cherry-echarts-wrapper");
			n && n.length && Array.from(n).forEach((e) => t.add(e)), t.size && this.$rehydrateChartsForContainers(t, e);
		} catch (e) {
			r.warn("rehydrate charts failed:", e);
		}
	}
	$enableLocaleObserver() {
		this.cherry && this.cherry.$event && this.cherry.$event.on(this.cherry.$event.Events.afterChangeLocale, (e) => {
			setTimeout(() => {
				let e = this.$getCherryRoot();
				this.$rebuildAllCharts(e);
			}, 0);
		});
	}
	$enableExportObserver(e) {
		let t = this.$getCherryRoot(e);
		if (!t || this.exportObservers.has(t)) return;
		let n = () => {
			this.$rebuildAllCharts(t);
		};
		window.addEventListener("cherry:export:done", n), this.exportObservers.set(t, n);
	}
	render(e, t, n, r) {
		let i = `chart-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, a = JSON.stringify(n), o = JSON.stringify(t);
		t.chartId = i, this.$buildEchartsThemeFromCss();
		let s = this.$generateChartOptions(e, n, t), c = {
			width: `${this.options.width}px`,
			height: `${this.options.height}px`,
			"min-height": "300px",
			display: "block",
			position: "relative",
			border: "1px solid var(--md-table-border)"
		}, l = Object.entries(c).map(([e, t]) => `${e}: ${t};`).join(" "), u = (e) => String(e).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), d = [
			"<div class=\"cherry-echarts-wrapper\"",
			` style="${u(l)}"`,
			` id="${u(i)}"`,
			` data-chart-type="${u(e)}"`,
			` data-table-data="${u(a)}"`,
			` data-chart-options="${u(o)}">`,
			"</div>"
		].join(""), f = r.previewer.getDom();
		return setTimeout(() => {
			let t = f.querySelectorAll(`#${i}`);
			t.length <= 0 || !this.echartsRef || (t.forEach((t) => {
				try {
					this.createChart(t, s, e);
				} catch (e) {
					t.innerHTML = r.options.engine.syntax.global.flowSessionContext ? "drawing..." : `<div style="text-align: center; color: red; transform: translateY(125px);">
              <div style="font-size: ${this.$theme().fontSize.title}px; color: ${this.$theme().color.error};">${this.cherry.locale.chartRenderError}</div>
              <div style="font-size: ${this.$theme().fontSize.base}px; color: ${this.$theme().color.text}; opacity: 0.7;">${x(e.message)}</div>
            </div>`;
				}
			}), this.cleanupInvalidInstances());
		}, 50), d;
	}
	addClickHighlightEffect(e, t) {
		let n = null;
		e.on("click", (i) => {
			r.log("Chart clicked:", i), n === i.dataIndex ? (n = null, this.clearHighlight(e, t)) : n = i.dataIndex;
		});
	}
	clearHighlight(e, t) {
		e.dispatchAction({
			type: "downplay",
			seriesIndex: 0
		});
		let n = e.getOption().series[0].data;
		n.forEach((e) => {
			e.itemStyle && (delete e.itemStyle.opacity, delete e.itemStyle.borderWidth, delete e.itemStyle.borderColor);
		}), e.setOption({ series: [{ data: n }] });
	}
	onDestroy() {
		if (this.cleanupInvalidInstances(), this.instances && this.instances.size > 0 && (this.instances.forEach((e) => {
			this.destroyChart(e);
		}), this.instances.clear()), this.themeObservers && this.themeObservers.size && (this.themeObservers.forEach((e) => {
			e.disconnect();
		}), this.themeObservers.clear()), this.exportObservers && this.exportObservers.size && (this.exportObservers.forEach((e) => {
			window.removeEventListener("cherry:export:done", e);
		}), this.exportObservers.clear()), this.dom) {
			let e = this.echartsRef.getInstanceByDom(this.dom);
			e && !e.isDisposed() && e.dispose(), this.dom = null;
		}
	}
}, T = {
	components: [{ options(e, t) {
		return t.title ? { title: {
			text: t.title.replace(/\s*,\s*$/, ""),
			left: "center",
			top: "bottom",
			textStyle: {
				color: t.engine.$theme().color.tooltipText,
				fontSize: 16
			}
		} } : {};
	} }],
	options(e, t) {
		let { engine: n } = t;
		return {
			aria: { enabled: !0 },
			backgroundColor: n.$theme().color.backgroundColor,
			color: n.$palette(),
			tooltip: {
				trigger: "item",
				backgroundColor: n.$theme().color.tooltipBg,
				borderColor: n.$theme().color.border,
				borderWidth: 1,
				textStyle: {
					color: n.$theme().color.tooltipText,
					fontSize: 12
				},
				extraCssText: "box-shadow: 0 2px 8px rgba(0,0,0,0.15); border-radius: 4px;"
			},
			toolbox: {
				show: !0,
				orient: "vertical",
				left: "right",
				top: "bottom",
				feature: { saveAsImage: {
					show: !0,
					title: n.cherry.locale.saveAsImage,
					type: n.options.renderer === "svg" ? "svg" : "png",
					backgroundColor: "#fff"
				} },
				iconStyle: { borderColor: n.$theme().color.border },
				emphasis: { iconStyle: { borderColor: n.$theme().color.borderHover } }
			}
		};
	}
}, E = { options(e, t) {
	let { engine: n } = t;
	return { legend: {
		type: "scroll",
		orient: "horizontal",
		left: "center",
		top: "top",
		textStyle: {
			color: n.$theme().color.text,
			fontSize: n.$theme().fontSize.base
		},
		itemWidth: 12,
		itemHeight: 12,
		selectedMode: "multiple",
		selectorLabel: {
			color: n.$theme().color.text,
			borderColor: n.$theme().color.border
		}
	} };
} }, D = {
	components: [T, E],
	options(e, t) {
		let { engine: n } = t, r = [], i = [];
		return e.rows.forEach((e) => {
			r.push(e[0]), i.push({
				name: e[0],
				data: e.slice(1).map((e) => n.$num(e))
			});
		}), {
			tooltip: {
				trigger: "axis",
				axisPointer: {
					label: { backgroundColor: "#6a7985" },
					crossStyle: { color: "#999" }
				},
				formatter: (e) => {
					var t, r;
					let i = `<div style="margin-bottom:4px;font-weight:bold;">${x((t = e == null || (r = e[0]) == null ? void 0 : r.axisValueLabel) == null ? "" : t)}</div>`;
					return e.forEach((e) => {
						i += "<div style=\"margin:2px 0;\">", i += `${n.$dot(e.color)}`, i += `<span style="font-weight:bold;">${x(e.seriesName)}</span>`, i += `<span style="float:right;margin-left:20px;font-weight:bold;">${x(e.value)}</span>`, i += "</div>";
					}), i;
				}
			},
			legend: { data: r },
			series: i,
			xAxis: n.$axis("category", {
				data: e.header.slice(1),
				axisTick: { alignWithLabel: !0 },
				axisLabel: {
					rotate: e.header.slice(1).some((e) => e.length > 4) ? 45 : 0,
					interval: 0
				}
			}),
			yAxis: n.$axis("value", {
				axisLabel: { formatter(e) {
					return e >= 1e6 ? `${(e / 1e6).toFixed(1)}M` : e >= 1e3 ? `${(e / 1e3).toFixed(1)}K` : e;
				} },
				nameTextStyle: { color: n.$theme().color.text }
			}),
			grid: n.$grid({
				left: "3%",
				top: "15%"
			}),
			dataZoom: n.$dataZoom(e.header.length > 8)
		};
	}
}, O = {
	components: [D],
	options(e, t) {
		let { engine: n } = t;
		return {
			"tooltip.axisPointer.type": "cross",
			"series.$item": n.$baseSeries("line")
		};
	}
}, k = {
	components: [D],
	options(e, t) {
		let { engine: n } = t;
		return {
			"tooltip.axisPointer.type": "shadow",
			"series.$item": n.$baseSeries("bar")
		};
	}
}, A = {
	components: [T, E],
	options(e, t) {
		let { engine: n } = t, r = e.header.slice(1).map((t) => {
			let r = Math.max(...e.rows.map((r) => {
				let i = e.header.indexOf(t);
				return n.$num(r[i]);
			}));
			return {
				name: t,
				max: Math.ceil(r * 1.2)
			};
		}), i = e.rows.map((e, t) => ({
			name: e[0],
			value: e.slice(1).map((e) => n.$num(e)),
			areaStyle: { opacity: .1 + t * .05 },
			lineStyle: { width: 2 },
			itemStyle: { borderWidth: 2 }
		}));
		return {
			"tooltip.formatter"(e) {
				let t = `<div style="margin-bottom:4px;font-weight:bold;">${n.$dot(e.color)}${x(e.name)}</div>`;
				return e.value.forEach((e, n) => {
					t += "<div style=\"margin:2px 0;\">", t += `<span style="font-weight:bold;">${x(r[n].name)}</span>`, t += `<span style="float:right;margin-left:20px;font-weight:bold;">${x(e)}</span>`, t += "</div>";
				}), t;
			},
			radar: {
				indicator: r,
				radius: "60%",
				center: ["50%", "50%"],
				splitNumber: 5,
				shape: "polygon",
				splitArea: { areaStyle: { color: n.$palette("radar").reverse() } },
				axisName: {
					color: n.$theme().color.text,
					fontSize: 12,
					fontWeight: "bold",
					formatter(e) {
						return e.length > 6 ? `${e.substr(0, 6)}...` : e;
					}
				},
				axisLine: { lineStyle: { color: "rgba(211, 253, 250, 0.8)" } },
				splitLine: { lineStyle: { color: "rgba(211, 253, 250, 0.8)" } }
			},
			series: [n.$baseSeries("radar", {
				name: n.cherry.locale.radarData,
				data: i,
				emphasis: {
					lineStyle: { width: 4 },
					areaStyle: { opacity: .3 }
				}
			})]
		};
	}
}, j = {
	components: [T],
	options(e, t) {
		let { engine: n } = t, r = e.header.slice(1), i = e.rows.map((e) => e[0]), a = [];
		e.rows.forEach((e, t) => {
			e.slice(1).forEach((e, r) => {
				a.push([
					r,
					t,
					n.$num(e)
				]);
			});
		});
		let o = a.map((e) => e[2]), s = Math.min(...o), c = Math.max(...o);
		return {
			"tooltip.formatter"(e) {
				return `${n.$dot(e.color)}${x(i[e.data[1]])}<br/>${x(r[e.data[0]])}: <strong>${x(e.data[2])}</strong>`;
			},
			grid: n.$grid({
				height: "50%",
				top: "10%",
				left: "10%",
				right: "10%"
			}),
			xAxis: n.$axis("category", {
				data: r,
				splitArea: { show: !0 }
			}),
			yAxis: n.$axis("category", {
				data: i,
				splitArea: { show: !0 }
			}),
			visualMap: {
				min: s,
				max: c,
				calculable: !0,
				orient: "horizontal",
				left: "center",
				bottom: "15%",
				inRange: { color: n.$palette("heatmap") },
				textStyle: {
					color: n.$theme().color.text,
					fontSize: n.$theme().fontSize.base
				}
			},
			series: [n.$baseSeries("heatmap", {
				name: n.cherry.locale.heatmapData,
				data: a,
				label: {
					show: !0,
					fontSize: 10
				},
				emphasis: { itemStyle: {
					shadowBlur: n.$theme().shadow.blur,
					shadowColor: n.$theme().shadow.color,
					borderWidth: 2,
					borderColor: n.$theme().color.emphasis
				} },
				select: { itemStyle: {
					borderWidth: 2,
					borderColor: n.$theme().color.emphasis,
					opacity: 1
				} },
				selectedMode: "single",
				animationEasing: "cubicOut"
			})]
		};
	}
}, M = {
	components: [T, E],
	options(e, t) {
		let { engine: n } = t, r = e.rows.map((e) => ({
			name: e[0],
			value: n.$num(e[1])
		}));
		return {
			tooltip: {
				trigger: "item",
				formatter: (e) => `${n.$dot(e.color)}${x(e.seriesName)}<br/>${x(e.name)}: ${x(e.value)} (${x(e.percent)}%)`
			},
			legend: {
				orient: "vertical",
				left: "left",
				top: "middle"
			},
			series: [n.$baseSeries("pie", {
				name: n.cherry.locale.pieData,
				radius: ["40%", "70%"],
				center: ["50%", "50%"],
				avoidLabelOverlap: !1,
				label: {
					show: !1,
					position: "center"
				},
				emphasis: {
					label: {
						show: !0,
						fontSize: "18",
						fontWeight: "bold"
					},
					itemStyle: {
						shadowBlur: n.$theme().shadow.blur,
						shadowOffsetX: 0,
						shadowColor: n.$theme().shadow.color,
						borderWidth: 3,
						borderColor: n.$theme().color.emphasis
					}
				},
				select: { itemStyle: {
					borderWidth: 3,
					borderColor: n.$theme().color.emphasis,
					opacity: 1
				} },
				selectedMode: "single",
				labelLine: { show: !1 },
				data: r,
				animationEasing: "cubicOut"
			})]
		};
	}
}, N = {
	components: [T, E],
	options(e, t) {
		let { engine: n } = t, i = [], a = !1, o = !1, s = t["cherry:mapping"];
		if (s && typeof s == "object") {
			let t = e.header, c = /* @__PURE__ */ new Map();
			t.forEach((e, t) => {
				c.set(e.trim(), t);
			});
			let l = {
				fatalErrors: [],
				warnings: [],
				columnIndexMap: {}
			}, u = ["x", "y"], d = [
				"size",
				"group",
				"series"
			];
			for (let e of u) s[e] || l.fatalErrors.push(`Required dimension "${e}" is not defined in "cherry:mapping".`);
			for (let [e, t] of Object.entries(s)) if (c.has(t)) l.columnIndexMap[e] = c.get(t);
			else {
				let n = `Mapping failed for dimension "${e}": Column "${t}" not found in table headers.`;
				u.includes(e) ? l.fatalErrors.push(n) : d.includes(e) && l.warnings.push(n);
			}
			if (l.fatalErrors.length > 0) return r.error(`Failed to render scatter chart due to FATAL configuration errors in "cherry:mapping":
- ${l.fatalErrors.join("\n- ")}\nAvailable columns are: [${t.slice(1).join(", ")}]`), { series: [] };
			l.warnings.length > 0 && r.warn(`Scatter chart rendered with WARNINGS due to configuration issues in "cherry:mapping":
- ${l.warnings.join("\n- ")}\nThese optional dimensions have been ignored.`);
			let { columnIndexMap: f } = l, p = f.x, m = f.y, h = f.size, g = f.group || f.series;
			a = typeof h == "number", o = typeof g == "number", i = e.rows.map((e) => {
				var t;
				return {
					name: e[0],
					x: n.$num(e[p]),
					y: n.$num(e[m]),
					size: a ? n.$num(e[h]) : void 0,
					seriesName: o ? String((t = e[g]) == null ? "" : t).trim() || "系列1" : null
				};
			});
		} else {
			let t = e.header, r = (e) => t.findIndex((t, n) => n > 0 && e.some((e) => String(t).toLowerCase().includes(e))), s = r(["x"]), c = r(["y"]), l = r(["size", "大小"]), u = r([
				"series",
				"group",
				"分组",
				"系列"
			]);
			u <= 0 && t.length >= 5 && (u = t.length - 1), a = l > 0, o = u > 0, i = e.rows.map((e) => {
				var t;
				let r = n.$num(e[s > 0 ? s : 1]), i = n.$num(e[c > 0 ? c : 2]), d = a ? n.$num(e[l]) : void 0, f = o ? String((t = e[u]) == null ? "" : t).trim() || "系列1" : null;
				return {
					name: e[0],
					x: r,
					y: i,
					size: d,
					seriesName: f
				};
			});
		}
		let c = this.buildSeriesFromParsedRows(i, a, o, n);
		return {
			tooltip: {
				trigger: "item",
				formatter(e) {
					let [t, r] = e.value || [];
					return `${n.$dot(e.color)}${x(e.seriesName)} ${x(e.name)}<br/>x: <strong>${x(t)}</strong><br/>y: <strong>${x(r)}</strong>`;
				}
			},
			grid: n.$grid(),
			xAxis: n.$axis("value"),
			yAxis: n.$axis("value"),
			series: c,
			legend: { data: c.map((e) => e.name) }
		};
	},
	buildSeriesFromParsedRows(e, t, n, r) {
		let i = Infinity, a = -Infinity;
		t && (e.forEach((e) => {
			typeof e.size == "number" && !Number.isNaN(e.size) && (i = Math.min(i, e.size), a = Math.max(a, e.size));
		}), Number.isFinite(i) && Number.isFinite(a) || (i = 0, a = 0));
		let o = [];
		if (n) {
			let n = /* @__PURE__ */ new Map();
			e.forEach((e) => {
				let r = {
					value: [e.x, e.y],
					name: e.name
				};
				if (t) {
					if (a === i) r.symbolSize = 12;
					else if (typeof e.size == "number" && !Number.isNaN(e.size)) {
						let t = (e.size - i) / (a - i);
						r.symbolSize = Math.round(6 + t * 22);
					} else r.symbolSize = 10;
				}
				let o = e.seriesName;
				n.has(o) || n.set(o, []), n.get(o).push(r);
			}), o = Array.from(n.entries()).map(([e, t]) => r.$baseSeries("scatter", {
				name: e,
				data: t,
				emphasis: {
					focus: "series",
					itemStyle: {
						shadowBlur: r.$theme().shadow.blur,
						shadowColor: r.$theme().shadow.color,
						borderWidth: 2,
						borderColor: r.$theme().color.emphasis
					}
				},
				select: { itemStyle: {
					borderWidth: 2,
					borderColor: r.$theme().color.emphasis,
					opacity: 1
				} },
				selectedMode: "single",
				animationEasing: "cubicOut"
			}));
		} else {
			let n = e.map((e) => {
				let n = {
					value: [e.x, e.y],
					name: e.name
				};
				if (t) {
					if (a === i) n.symbolSize = 12;
					else if (typeof e.size == "number" && !Number.isNaN(e.size)) {
						let t = (e.size - i) / (a - i);
						n.symbolSize = Math.round(6 + t * 22);
					} else n.symbolSize = 10;
				}
				return n;
			});
			o = [r.$baseSeries("scatter", {
				name: r.cherry.locale.scatterData,
				data: n,
				emphasis: {
					focus: "series",
					itemStyle: {
						borderWidth: 2,
						borderColor: r.$theme().color.emphasis
					}
				},
				select: { itemStyle: {
					borderWidth: 2,
					borderColor: r.$theme().color.emphasis,
					opacity: 1
				} },
				selectedMode: "single",
				animationEasing: "cubicOut"
			})];
		}
		return o;
	}
}, P = {
	components: [T],
	options(e, t) {
		let { engine: n } = t, r = [], i = /* @__PURE__ */ new Set();
		e.rows.forEach((e) => {
			let t = String(e[0] || "").trim(), a = String(e[1] || "").trim(), o = n.$num(e[2]);
			t && a && o > 0 && (r.push({
				source: t,
				target: a,
				value: o
			}), i.add(t), i.add(a));
		});
		let a = Array.from(i).map((e) => ({ name: e }));
		return {
			tooltip: { trigger: "item" },
			series: [n.$baseSeries("sankey", {
				layout: "none",
				emphasis: { focus: "adjacency" },
				data: a,
				links: r,
				orient: "horizontal",
				label: {
					show: !0,
					position: "right",
					fontSize: n.$theme().fontSize.base,
					color: n.$theme().color.text
				},
				lineStyle: {
					color: "source",
					curveness: .5
				}
			})],
			color: n.$palette("sankey")
		};
	}
}, F = { options(e, t) {
	let { engine: n } = t;
	return n.echartsRef ? {
		title: {
			text: `${n.cherry.locale.mapChartLoading}...`,
			left: "center",
			top: "middle",
			textStyle: {
				color: n.$theme().color.text,
				fontSize: n.$theme().fontSize.title
			}
		},
		graphic: { elements: [{
			type: "text",
			left: "center",
			top: "60%",
			style: {
				text: n.cherry.locale.mapChartLoadingTip,
				font: "12px sans-serif",
				fill: n.$theme().color.text,
				opacity: .7
			}
		}] }
	} : { title: {
		text: `${n.cherry.locale.chartRenderError} : ${n.cherry.locale.chartLibraryNotLoadedTip}`,
		left: "center",
		textStyle: { color: n.$theme().color.error }
	} };
} }, I = {
	components: [T],
	options(e, t) {
		let { engine: n } = t, r = e.rows.map((e) => {
			let t = e[0];
			return {
				name: B(t),
				value: n.$num(e[1])
			};
		});
		return {
			"tooltip.formatter": (e) => `${x(e.name)}: ${x(e.value || 0)}`,
			visualMap: {
				min: Math.min(...r.map((e) => e.value)),
				max: Math.max(...r.map((e) => e.value)),
				left: "left",
				top: "bottom",
				text: [n.cherry.locale.high, n.cherry.locale.low],
				calculable: !0,
				inRange: { color: n.$palette("map") },
				textStyle: {
					color: n.$theme().color.text,
					fontSize: n.$theme().fontSize.base
				}
			},
			series: [{
				name: n.cherry.locale.mapData,
				type: "map",
				map: t.mapDataSource || "china",
				roam: !0,
				label: {
					show: !0,
					fontSize: n.$theme().fontSize.base
				},
				data: r,
				emphasis: {
					label: {
						show: !0,
						fontSize: n.$theme().fontSize.base,
						fontWeight: "bold"
					},
					itemStyle: {
						shadowBlur: 10,
						shadowOffsetX: 0,
						shadowColor: n.$theme().shadow.color
					}
				}
			}]
		};
	}
}, L = { options(e, t) {
	let { engine: n } = t;
	return {
		title: {
			text: n.cherry.locale.mapChartError,
			subtext: n.cherry.locale.mapChartErrorTip,
			left: "center",
			top: "40%",
			textStyle: {
				fontSize: n.$theme().fontSize.title,
				color: n.$theme().color.error
			},
			subtextStyle: {
				fontSize: n.$theme().fontSize.base,
				color: n.$theme().color.text,
				opacity: .7
			}
		},
		graphic: {
			type: "text",
			left: "center",
			top: "60%",
			style: {
				text: n.cherry.locale.mapChartRetry,
				fontSize: n.$theme().fontSize.base,
				fill: n.$theme().color.primary,
				cursor: "pointer"
			},
			onclick: () => {
				let e = document.querySelector(`[id="${t.chartId}"][data-chart-type="map"]`);
				R.$showChartWithHandler(e, t, F), R.$loadMapData(null, t);
			}
		}
	};
} }, R = {
	options(e, t) {
		let n = t && t.mapDataSource ? t.mapDataSource : null, r = document.querySelector(`[id="${t.chartId}"][data-chart-type="map"]`);
		if (r && r.getAttribute("data-map-status") === "failed") return V(L, e, t);
		if (n) {
			var i, a;
			return (i = t.engine.echartsRef) != null && (a = i.getMap) != null && a.call(i, n) ? V(I, e, t) : (this.$loadMapData(e, t), V(F, e, t));
		}
		let o = this.$getAllPossibleMapSources(t), s = !1, c = null;
		for (let e of o) {
			var l, u;
			if ((l = t.engine.echartsRef) != null && (u = l.getMap) != null && u.call(l, e)) {
				s = !0, c = e;
				break;
			}
		}
		return s ? V(I, e, d(d({}, t), {}, { mapDataSource: c })) : (this.$loadMapData(e, t), V(F, e, t));
	},
	$getAllPossibleMapSources(e) {
		var t;
		let n = [];
		return e && e.mapDataSource && n.push(e.mapDataSource), e != null && (t = e.engine) != null && (t = t.cherryOptions) != null && (t = t.toolbars) != null && (t = t.config) != null && (t = t.mapTable) != null && t.sourceUrl && (n = n.concat(e.engine.cherryOptions.toolbars.config.mapTable.sourceUrl)), n = n.concat(["https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json", "./assets/data/china.json"]), n;
	},
	$loadMapData(e, t) {
		let n = this.$getAllPossibleMapSources(t);
		if (t && t.chartId) {
			let e = document.querySelector(`[id="${t.chartId}"][data-chart-type="map"]`);
			e && e.setAttribute("data-map-status", "loading");
		}
		!n || n.length === 0 ? this.$handleMapLoadFailure(t) : this.$tryLoadMapDataFromPaths(n, 0, t);
	},
	$tryLoadMapDataFromPaths(e, t, n) {
		if (t >= e.length) {
			this.$handleMapLoadFailure(n);
			return;
		}
		let i = e[t];
		this.$fetchMapData(i).then((e) => {
			var t, r;
			return (t = n.engine.echartsRef) == null || (r = t.registerMap) == null || r.call(t, i, e), this.$refreshMapChart(n.chartId, i, n.engine), e;
		}).catch((e) => {
			r.warn(`Map data loading failed (${i}):`, e.message), this.$handleMapLoadFailure(n);
		});
	},
	$handleMapLoadFailure(e) {
		if (e && e.chartId) {
			let t = document.querySelector(`[id="${e.chartId}"][data-chart-type="map"]`);
			t && (t.setAttribute("data-map-status", "failed"), this.$showChartWithHandler(t, e, L));
		}
	},
	$showChartWithHandler(e, t, n) {
		if (t.engine && t.engine.echartsRef) {
			let r = V(n, null, t), i = t.engine.echartsRef.getInstanceByDom(e);
			i ? i.setOption(r, !0) : t.engine.createChart(e, r, "map");
		}
	},
	$fetchMapData(e) {
		return y(function* () {
			let t = yield fetch(e, { referrerPolicy: "no-referrer" });
			if (!t.ok) throw Error(`HTTP error! status: ${t.status} for ${e}`);
			return yield t.json();
		})();
	},
	$refreshMapChart(e, t, n) {
		let r = document.querySelector(`[id="${e}"][data-chart-type="map"]`), i = r.getAttribute("data-table-data"), a = r.getAttribute("data-chart-options");
		if (i && n.echartsRef) try {
			let e = JSON.parse(i), o = a ? JSON.parse(a) : {};
			o.engine = n, H(o, { mapDataSource: t });
			let s = V(I, e, o), c = n.echartsRef.getInstanceByDom(r);
			c ? (c.clear(), c.setOption(s, !0)) : n.createChart(r, s, "map"), r.setAttribute("data-map-status", "success");
		} catch (e) {}
	}
}, z = {
	北京: "北京市",
	天津: "天津市",
	上海: "上海市",
	重庆: "重庆市",
	河北: "河北省",
	山西: "山西省",
	辽宁: "辽宁省",
	吉林: "吉林省",
	黑龙江: "黑龙江省",
	江苏: "江苏省",
	浙江: "浙江省",
	安徽: "安徽省",
	福建: "福建省",
	江西: "江西省",
	山东: "山东省",
	河南: "河南省",
	湖北: "湖北省",
	湖南: "湖南省",
	广东: "广东省",
	海南: "海南省",
	四川: "四川省",
	贵州: "贵州省",
	云南: "云南省",
	陕西: "陕西省",
	甘肃: "甘肃省",
	青海: "青海省",
	台湾: "台湾省",
	内蒙古: "内蒙古自治区",
	广西: "广西壮族自治区",
	西藏: "西藏自治区",
	宁夏: "宁夏回族自治区",
	新疆: "新疆维吾尔自治区",
	香港: "香港特别行政区",
	澳门: "澳门特别行政区"
}, B = (e) => {
	let t = e.trim();
	if (z[t]) return z[t];
	if (t.endsWith("市") || t.endsWith("省") || t.endsWith("自治区") || t.endsWith("特别行政区")) return t;
	for (let [e, n] of Object.entries(z)) if (n.includes(t) || t.includes(e)) return n;
	return t;
};
function V(e, t, n) {
	let r;
	if (!e.components || e.components.length === 0) r = {};
	else {
		r = V(e.components[0], t, n);
		for (let i of e.components.slice(1)) H(r, V(i, t, n));
	}
	return H(r, e.options(t, n)), r;
}
function H(e, t) {
	for (let n of Object.keys(t)) if (Object.prototype.hasOwnProperty.call(t, n)) {
		let r = n.split("."), i = e;
		for (let e of r.slice(0, -1)) (typeof i[e] != "object" || i[e] === null || i[e] === void 0) && (i[e] = {}), i = i[e];
		let a = r[r.length - 1];
		if (Array.isArray(i) && a === "$item") for (let e of i) H(e, t[n]);
		else typeof i[a] == "object" && typeof t[n] == "object" ? H(i[a], t[n]) : i[a] = t[n];
	}
	return e;
}
export { w as default };
