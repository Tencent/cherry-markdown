// \0@oxc-project+runtime@0.155.0/helpers/esm/typeof.js
function e(t) {
	"@babel/helpers - typeof";
	return e = typeof Symbol == "function" && typeof Symbol.iterator == "symbol" ? function(e) {
		return typeof e;
	} : function(e) {
		return e && typeof Symbol == "function" && e.constructor === Symbol && e !== Symbol.prototype ? "symbol" : typeof e;
	}, e(t);
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/toPrimitive.js
function t(t, n) {
	if (e(t) != "object" || !t) return t;
	var r = t[Symbol.toPrimitive];
	if (r !== void 0) {
		var i = r.call(t, n || "default");
		if (e(i) != "object") return i;
		throw TypeError("@@toPrimitive must return a primitive value.");
	}
	return (n === "string" ? String : Number)(t);
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/toPropertyKey.js
function n(n) {
	var r = t(n, "string");
	return e(r) == "symbol" ? r : r + "";
}
// \0@oxc-project+runtime@0.155.0/helpers/esm/defineProperty.js
function r(e, t, r) {
	return (t = n(t)) in e ? Object.defineProperty(e, t, {
		value: r,
		enumerable: !0,
		configurable: !0,
		writable: !0
	}) : e[t] = r, e;
}
// src/core/SyntaxBase.js
var i = !1, a = {
	SEN: "sentence",
	PAR: "paragraph",
	DEFAULT: "sentence"
}, o = class {
	constructor(e) {
		r(this, "$engine", void 0), r(this, "$locale", void 0), r(this, "$externals", void 0), this.RULE = this.rule(e);
	}
	getType() {
		return this.constructor.HOOK_TYPE || a.DEFAULT;
	}
	getName() {
		return this.constructor.HOOK_NAME;
	}
	afterInit(e) {
		typeof e == "function" && e();
	}
	setLocale(e) {
		this.$locale = e;
	}
	beforeMakeHtml(e) {
		return e;
	}
	makeHtml(e) {
		return e;
	}
	afterMakeHtml(e) {
		return e;
	}
	onKeyDown(e, t) {}
	getOnKeyDown() {
		return this.onKeyDown || !1;
	}
	getAttributesTest() {
		return /^(color|fontSize|font-size|id|title|class|target|underline|line-through|overline|sub|super)$/;
	}
	$testAttributes(e, t) {
		this.getAttributesTest().test(e) && t();
	}
	getAttributes(e) {
		return {
			attrs: {},
			str: e
		};
	}
	static getMathJaxConfig() {
		return i;
	}
	static setMathJaxConfig(e) {
		i = e;
	}
	test(e) {
		return this.RULE.reg ? this.RULE.reg.test(e) : !1;
	}
	rule(e) {
		return {
			begin: "",
			end: "",
			content: "",
			reg: /* @__PURE__ */ RegExp("")
		};
	}
	mounted() {}
};
r(o, "HOOK_NAME", "default"), r(o, "HOOK_TYPE", a.DEFAULT);
// src/utils/lineFeed.js
function s(e, t, n = !1) {
	if (!/^\n/.test(e)) return t;
	if (n) {
		var r, i;
		return ((r = (i = e.match(/^\n+/g)) == null || (i = i[0]) == null ? void 0 : i.length) == null ? 0 : r) > 1 ? `\n\n${t}` : `\n${t}`;
	}
	return `\n\n${t}`;
}
// src/utils/config.js
function c(e) {
	return typeof localStorage < "u" && localStorage.getItem(`cherry-${e}`) !== null;
}
function l() {
	let e = "false";
	return typeof localStorage < "u" && (e = localStorage.getItem("cherry-classicBr")), e === "true";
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
			r(e, t, n[t]);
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
function h(e) {
	return typeof e == "string" ? e.replace(/["'<>]/g, (e) => f[e] || e) : "";
}
function g(e) {
	let t = [], n = e.length, r = 0;
	for (; r < n;) {
		let i = e.indexOf("<", r);
		if (i === -1) break;
		if (e.startsWith("<!--", i)) {
			let a = e.indexOf("-->", i + 4), o = a === -1 ? n : a + 3;
			t.push([i, o]), r = o;
			continue;
		}
		let a = e[i + 1];
		if (!a || !/[a-zA-Z!/?]/.test(a)) {
			r = i + 1;
			continue;
		}
		let o = i + 2, s = "";
		for (; o < n;) {
			let t = e[o];
			if (s) t === s && (s = "");
			else if (t === "\"" || t === "'") s = t;
			else if (t === ">") break;
			o += 1;
		}
		let c = o < n ? o + 1 : n;
		t.push([i, c]), r = c;
	}
	return t;
}
function _(e, t, n) {
	if (typeof e != "string" || !e) return e;
	let r = new RegExp(t.source, t.flags.includes("g") ? t.flags : `${t.flags}g`);
	r.lastIndex = 0;
	let i = r.exec(e);
	if (i === null) return e;
	let a = g(e), o = 0, s = "", c = 0;
	for (; i !== null;) {
		let t = i.index;
		for (; o < a.length && a[o][1] <= t;) o += 1;
		let l = o < a.length && a[o][0] <= t, u = n(...i);
		s += e.slice(c, t), s += l ? h(u) : u, c = t + i[0].length, i[0].length === 0 && (r.lastIndex += 1), i = r.exec(e);
	}
	return s + e.slice(c);
}
// src/utils/LRUCache.js
var v = class {
	constructor(e) {
		this.capacity = e, this.cache = /* @__PURE__ */ new Map();
	}
	get(e) {
		if (!this.cache.has(e)) return;
		let t = this.cache.get(e);
		return this.cache.delete(e), this.cache.set(e, t), t;
	}
	set(e, t) {
		if (this.cache.has(e) && this.cache.delete(e), this.cache.size >= this.capacity) {
			let e = this.cache.keys(), t = Math.min(100, this.cache.size);
			for (let n = 0; n < t; n++) {
				let t = e.next();
				if (t.done) break;
				let n = t.value;
				this.cache.delete(n);
			}
		}
		this.cache.set(e, t);
	}
	has(e) {
		return this.cache.has(e);
	}
	delete(e) {
		return this.cache.delete(e);
	}
	clear() {
		this.cache.clear();
	}
	keys() {
		return Array.from(this.cache.keys());
	}
	values() {
		return Array.from(this.cache.values());
	}
	entries() {
		return Array.from(this.cache.entries());
	}
	get size() {
		return this.cache.size;
	}
}, y = "Cherry$$PARAGRAPH_HOOK", b = 0, x = class e extends o {
	static resetCacheCounter() {
		b = 0;
	}
	static allocateCacheKey() {
		let e = `~~C${b}`;
		return b += 1, e;
	}
	constructor({ needCache: t, defaultCache: n = {} } = { needCache: !1 }) {
		super({}), this.needCache = !!t, this.sign = "", t && (this.cache = new v(2e3), this.cacheKey = e.allocateCacheKey()), this.cacheData = {}, this.cacheDataMap = [];
	}
	cacheAndGetData(e, t, n, r, i = !1) {
		return this.cacheData[e] ? i && (this.cacheData[e] = t(e)) : (this.cacheDataMap.length > n && this.cacheDataMap.splice(r).forEach((e) => {
			delete this.cacheData[e];
		}), this.cacheData[e] = t(e), this.cacheDataMap.push(e)), this.cacheData[e];
	}
	clearCache() {
		var e;
		(e = this.cache) == null || e.clear(), this.cacheData = {}, this.cacheDataMap = [];
	}
	initBrReg(e = !1) {
		this.classicBr = c("classicBr") ? l() : e, this.removeBrAfterBlock = null, this.removeBrBeforeBlock = null, this.removeNewlinesBetweenTags = null;
	}
	$cleanParagraph(e) {
		let t = e.replace(/^\n+/, "").replace(/\n+$/, "");
		return this.classicBr ? t : this.joinRawHtml(t).replace(/\n/g, "<br>").replace(/\r/g, "\n");
	}
	joinRawHtml(e) {
		if (!this.removeBrAfterBlock) {
			var t, n;
			let e = (t = (n = this.$engine.htmlWhiteListAppend) == null ? void 0 : n.split("|")) == null ? [] : t;
			e = e.map((e) => /[a-z-]+/gi.test(e) ? e : null).filter((e) => e !== null);
			let r = e.concat(m).join("|");
			this.removeBrAfterBlock = RegExp(`<(${r})(>| [^>]*?>)[^\\S\\n]*?\\n`, "ig"), this.removeBrBeforeBlock = RegExp(`\\n[^\\S\\n]*?<\\/(${r})>[^\\S\\n]*?\\n`, "ig"), this.removeNewlinesBetweenTags = RegExp(`<\\/(${r})>[^\\S\\n]*?\\n([^\\S\\n]*?)<(${r})(>| [^>]*?>)`, "ig");
		}
		return e.replace(this.removeBrAfterBlock, "<$1$2").replace(this.removeBrBeforeBlock, "</$1>").replace(this.removeNewlinesBetweenTags, "</$1>\r$2<$3$4");
	}
	toHtml(e, t) {
		return e;
	}
	beforeMakeHtml(e, t = (e) => ({
		sign: "",
		html: e
	})) {
		return e;
	}
	makeHtml(e, t = (e) => ({
		sign: "",
		html: e
	})) {
		return this.needCache ? e : t(e).html;
	}
	afterMakeHtml(e, t = (e) => ({
		sign: "",
		html: e
	})) {
		return this.restoreCache(e);
	}
	isContainsCache(t, n) {
		if (n) {
			let n = /^(\s*~~C\d+I\w+\$\s*)+$/g.test(t), r = RegExp(`~~C\\d+I${e.IN_PARAGRAPH_CACHE_KEY_PREFIX_REGEX}\\w+\\$`, "g").test(t);
			return n && !r;
		}
		return RegExp(`~~C\\d+I(?!${e.IN_PARAGRAPH_CACHE_KEY_PREFIX_REGEX})\\w+\\$`, "g").test(t);
	}
	$splitHtmlByCache(t) {
		let n = RegExp(`\\n*~~C\\d+I(?!${e.IN_PARAGRAPH_CACHE_KEY_PREFIX_REGEX})\\w+\\$\\n?`, "g");
		return {
			caches: t.match(n),
			contents: t.split(n)
		};
	}
	makeExcludingCached(e, t) {
		let { caches: n, contents: r } = this.$splitHtmlByCache(e), i = r.map(t), a = "";
		for (let e = 0; e < i.length; e++) a += i[e], n && n[e] && (a += n[e].trim());
		return a;
	}
	getCacheWithSpace(e, t, n = !1) {
		var r, i, a, o;
		let c = (r = (i = t.match(/^\n+/)) == null ? void 0 : i[0]) == null ? "" : r, l = (a = (o = t.match(/\n+$/)) == null ? void 0 : o[0]) == null ? "" : a;
		return n ? s(t, e) : `${c}${e}${l}`;
	}
	getLineCount(t, n = "") {
		var r, i;
		let a = t, o = (r = (i = n.match(/^\n+/g)) == null || (i = i[0]) == null ? void 0 : i.length) == null ? 0 : r;
		o = +(o === 1), a = a.replace(/^\n+/g, "");
		let s = RegExp(`\n*~~C\\d+I(?:${e.IN_PARAGRAPH_CACHE_KEY_PREFIX_REGEX})?\\w+?_L(\\d+)\\$`, "g"), c = 0;
		return a = a.replace(s, (e, t) => (c += parseInt(t, 10), e.replace(/^\n+/g, ""))), o + c + (a.match(/\n/g) || []).length + 1;
	}
	pushCache(e, t = "", n = 0) {
		if (!this.needCache) return;
		let r = t || this.$engine.hash(e), i = `${this.cacheKey}I${r}_L${n}$`;
		return this.cache.set(r, {
			content: e,
			key: i
		}), this.$keepPlaceholder(i, e);
	}
	$keepPlaceholder(e, t) {
		var n;
		return (n = this.$engine) == null || (n = n.paragraphPlaceholders) == null || n.set(e, t), e;
	}
	popCache(e) {
		var t;
		if (this.needCache) return ((t = this.cache.get(e)) == null ? void 0 : t.content) || "";
	}
	testHasCache(e) {
		let t = this.needCache && this.cache.get(e);
		return t ? this.$keepPlaceholder(t.key, t.content) : !1;
	}
	resetCache() {}
	$restoresAfterSanitize() {
		var e;
		let t = (e = this.$engine) == null || (e = e.hooks) == null ? void 0 : e.paragraph;
		if (!Array.isArray(t)) return !0;
		let n = t.findIndex((e) => {
			var t;
			return ((t = e.getName) == null ? void 0 : t.call(e)) === "htmlBlock";
		});
		if (n === -1) return !0;
		let r = t.indexOf(this);
		return r === -1 || r < n;
	}
	restoreCache(t) {
		if (!this.needCache) return t;
		let n = RegExp(`${this.cacheKey}I((?:${e.IN_PARAGRAPH_CACHE_KEY_PREFIX_REGEX})?\\w+)\\$`, "g"), r = (e, t) => {
			var n;
			return this.popCache(t.replace(/_L\d+$/, "")) || ((n = this.$engine) == null || (n = n.paragraphPlaceholders) == null ? void 0 : n.get(e)) || "";
		};
		return this.$restoresAfterSanitize() ? _(t, n, r) : t.replace(n, r);
	}
	checkCache(e, t, n = 0) {
		this.sign = this.$engine.hash(e);
		let r = this.cache.get(this.sign);
		return r ? this.$keepPlaceholder(`${this.cacheKey}I${this.sign}_L${n}$`, r.content) : this.toHtml(e, t);
	}
	mounted() {}
	signWithCache(e) {
		return !1;
	}
};
r(x, "HOOK_TYPE", a.PAR), r(x, y, !0), r(x, "IN_PARAGRAPH_CACHE_KEY_PREFIX", "!"), r(x, "IN_PARAGRAPH_CACHE_KEY_PREFIX_REGEX", "\\!");
// src/addons/advance/cherry-tapd-html-tag-plugin.js
var S = class extends x {
	constructor() {
		super({ needCache: !0 });
	}
	makeHtml(e, t = (e) => ({
		sign: "",
		html: e
	})) {
		return e.replace(this.RULE.reg, (e) => {
			let n = e.split(/[\r\n]/).length, r = e.replace("[html]", "").replace("[/html]", "").replace(/[\r\n]/g, "").replace(/&#60;/g, "<").replace(/&#62;/g, ">").replace("style=\"LAYOUT-GRID", "style=\"");
			return r = this._trimScripTag(r), `<div data-lines="${n}" data-sign="${t(r).sign}">${r}</div>`;
		});
	}
	rule() {
		return {
			begin: "",
			end: "",
			content: "",
			reg: /\[html\]([\s\S]*?)\[\/html\]/g
		};
	}
	_trimScripTag(e) {
		return e.replace(/(<(?:script|script\s[^>]*)>)([\s\S]*?)(<\/script>)/gi, "").replace(/(<iframe [^>]*>)|(<\/iframe>)/gi, "");
	}
};
r(S, "HOOK_NAME", "tapdHtmlTag");
export { S as default };
