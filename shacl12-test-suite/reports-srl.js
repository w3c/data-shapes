'use strict'

const MF = 'http://www.w3.org/2001/sw/DataAccess/tests/test-manifest#'
const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
const RDFS = 'http://www.w3.org/2000/01/rdf-schema#'
const EARL = 'http://www.w3.org/ns/earl#'
const DOAP = 'http://usefulinc.com/ns/doap#'
const DC = ['http://purl.org/dc/terms/', 'http://purl.org/dc/elements/1.1/']

const TESTS_BASE = new URL('tests/sparql-rl/', location.href).href
const REPORTS_PATH = 'reports/sparql-rl' // relative to the page; also appended to GitHub repository paths
const REPORTS_BASE = new URL(REPORTS_PATH + '/', location.href).href
const ROOT_MANIFEST = new URL('manifest-sparql-rl.ttl', TESTS_BASE).href


// Creates a DOM element; children may be strings (added as text, never as HTML) or nodes
function el(tag, attrs = {}, ...children) {
	const e = document.createElement(tag)
	for (const [name, value] of Object.entries(attrs)) {
		if (value != null) {
			e.setAttribute(name, value)
		}
	}
	for (const child of children.flat()) {
		if (child != null) {
			e.append(child)
		}
	}
	return e
}

function localName(iri) {
	return iri.replace(/^.*[#/]/, '')
}

function safeHref(iri) {
	return /^https?:\/\//.test(iri) ? iri : null
}

function showMessage(text, isError) {
	document.getElementById('messages').append(el('p', { class: isError ? 'error' : 'muted' }, text))
}


// Limits the number of concurrent requests, as simple web servers drop connections when hundreds of
// test files are requested at once
const MAX_CONCURRENT_FETCHES = 8
let activeFetches = 0
const waitingFetches = []

async function limitedFetch(url) {
	if (activeFetches >= MAX_CONCURRENT_FETCHES) {
		await new Promise(resolve => waitingFetches.push(resolve))
	}
	activeFetches++
	try {
		return await fetch(url)
	}
	finally {
		activeFetches--
		waitingFetches.shift()?.()
	}
}

// The progress of the loading, shown in place of the results until they are rendered. The total number
// of files is not known in advance, because the manifests of the test suite are discovered while loading,
// so the bar shows the loaded files against the files found so far.
const progress = {
	phase: 'the test suite',
	requested: 0,
	loaded: 0,

	setPhase(phase) {
		this.phase = phase
		this.requested = 0
		this.loaded = 0
		this.update()
	},

	fileRequested() {
		this.requested++
		this.update()
	},

	fileLoaded() {
		this.loaded++
		this.update()
	},

	update() {
		const bar = document.getElementById('progress')
		const status = document.getElementById('status')
		if (!bar || !status) {
			return
		}
		bar.max = Math.max(this.requested, 1)
		bar.value = this.loaded
		status.textContent = this.requested === 0
			? `Loading ${this.phase}…`
			: `Loading ${this.phase}: ${this.loaded} of ${this.requested} files`
	},
}

async function loadTurtle(url) {
	progress.fileRequested()
	try {
		const response = await limitedFetch(url)
		if (!response.ok) {
			throw new Error(`${url}: HTTP ${response.status}`)
		}
		const text = await response.text()
		return new N3.Store(new N3.Parser({ baseIRI: url }).parse(text))
	}
	finally {
		progress.fileLoaded()
	}
}

function objects(store, subject, predicate) {
	return store.getObjects(subject, N3.DataFactory.namedNode(predicate), null)
}

function object(store, subject, predicate) {
	return objects(store, subject, predicate)[0]
}

function firstLiteral(store, subject, predicates) {
	for (const p of predicates) {
		const o = object(store, subject, p)
		if (o) {
			return o.value
		}
	}
	return null
}

function listItems(store, list) {
	const items = []
	while (list && list.value !== RDF + 'nil') {
		const first = object(store, list, RDF + 'first')
		if (first) {
			items.push(first)
		}
		list = object(store, list, RDF + 'rest')
	}
	return items
}


// Prefixes stripped from test IRIs to form test keys: the local tests folder, plus every
// mf:assumedTestBase declared by a manifest (seeded with the published base as a fallback)
const TEST_IRI_BASES = new Set([TESTS_BASE, 'https://w3c.github.io/rdf-tests/sparql-rl/'])

// Maps the IRI of a test case to its path relative to the tests folder, e.g. "syntax/test_1";
// also accepts the urn:x-shacl-test:/sparql-rl/... form used by SHACL test suite EARL reports
function testKey(iri) {
	if (iri.startsWith('urn:x-shacl-test:')) {
		return iri.substring('urn:x-shacl-test:'.length).replace(/^\/+/, '').replace(/^sparql-rl\//, '')
	}
	for (const base of TEST_IRI_BASES) {
		if (iri.startsWith(base)) {
			return iri.substring(base.length)
		}
	}
	return iri
}


// The group of a manifest's tests: the manifest's directory relative to the tests folder,
// e.g. "syntax", or "." for the tests folder itself
function groupOfManifest(manifestURL) {
	const dir = manifestURL.substring(0, manifestURL.lastIndexOf('/') + 1)
	if (!dir.startsWith(TESTS_BASE)) {
		return dir // manifest outside the tests folder: use its full directory URL
	}
	return dir.substring(TESTS_BASE.length).replace(/\/$/, '') || '.'
}


// Collects the test cases from the given manifest and (recursively) its mf:includes, in include
// order; each manifest with entries becomes a group, keyed by its directory
async function collectTests(manifestURL, tests, groups, visited) {
	if (visited.has(manifestURL)) {
		return
	}
	visited.add(manifestURL)
	const store = await loadTurtle(manifestURL)
	const includes = []
	for (const manifest of store.getSubjects(N3.DataFactory.namedNode(RDF + 'type'), N3.DataFactory.namedNode(MF + 'Manifest'), null)) {
		for (const base of objects(store, manifest, MF + 'assumedTestBase')) {
			TEST_IRI_BASES.add(base.value)
		}
		for (const include of objects(store, manifest, MF + 'include')) {
			if (include.termType === 'BlankNode' || include.value === RDF + 'nil') {
				includes.push(...listItems(store, include).map(item => item.value)) // RDF collection
			}
			else {
				includes.push(include.value) // direct IRI
			}
		}
		for (const entries of objects(store, manifest, MF + 'entries')) {
			const items = listItems(store, entries)
			const group = groupOfManifest(manifestURL)
			if (items.length > 0 && !groups.has(group)) {
				groups.set(group, { id: group, label: firstLiteral(store, manifest, [RDFS + 'label']) })
			}
			for (const entry of items) {
				const key = testKey(entry.value)
				const type = object(store, entry, RDF + 'type')
				tests.set(key, {
					key,
					group,
					file: manifestURL,
					type: type ? localName(type.value) : '',
					name: firstLiteral(store, entry, [MF + 'name']),
					comment: firstLiteral(store, entry, [RDFS + 'comment']),
				})
			}
		}
	}
	for (const url of includes) {
		await collectTests(url, tests, groups, visited)
	}
}


// Returns the .ttl files linked from the web server's HTML listing of the reports folder (as produced for
// example by "python3 -m http.server"), or null if the server does not produce such a listing
async function listReportFilesFromDirectoryListing() {
	try {
		const response = await fetch(REPORTS_BASE)
		if (!response.ok || !(response.headers.get('content-type') || '').includes('html')) {
			return null
		}
		const doc = new DOMParser().parseFromString(await response.text(), 'text/html')
		const urls = [...doc.querySelectorAll('a[href]')]
			.map(a => new URL(a.getAttribute('href'), REPORTS_BASE))
			.filter(url => url.pathname.endsWith('.ttl') && url.href.startsWith(REPORTS_BASE) && !url.href.substring(REPORTS_BASE.length).includes('/'))
			.map(url => url.href)
		return urls.length > 0 ? [...new Set(urls)] : null
	}
	catch (ex) {
		return null
	}
}


// Derives the GitHub repository location of the reports folder from the page URL, for GitHub Pages
// (https://owner.github.io/repo/path/reports.html, from the Pages branch) and raw.githack.com
// (https://raw.githack.com/owner/repo/branch/path/reports.html), or returns null for other hosts
function githubLocationOfPage() {
	const segments = location.pathname.split('/').filter(s => s)
	if (!location.pathname.endsWith('/')) {
		segments.pop() // reports.html
	}
	if (location.hostname.endsWith('.github.io') && segments.length >= 1) {
		const [repo, ...path] = segments
		return { owner: location.hostname.split('.')[0], repo, ref: null, path: [...path, REPORTS_PATH].join('/') }
	}
	if (/^(raw|rawcdn)\.githack\.com$/.test(location.hostname) && segments.length >= 3) {
		const [owner, repo, ref, ...path] = segments
		return { owner, repo, ref, path: [...path, REPORTS_PATH].join('/') }
	}
	return null
}


// Lists the .ttl files of the reports folder: from the ?reports= parameter, from the web server's listing of
// the folder (e.g. when served locally), or else from the GitHub contents API, as GitHub Pages and
// raw.githack.com have no listings. On these hosts, the repository, branch and folder are derived from the
// page URL, otherwise the folder of the W3C repository is listed, and the files of that name are loaded
// from the local folder.
async function listReportFiles() {
	const param = new URLSearchParams(location.search).get('reports')
	if (param) {
		return param.split(',').map(s => s.trim()).filter(s => s).map(s => new URL(s, REPORTS_BASE).href)
	}

	const github = githubLocationOfPage()
	if (!github) {
		const listed = await listReportFilesFromDirectoryListing()
		if (listed) {
			return listed
		}
	}

	const { owner, repo, ref, path } = github || { owner: 'w3c', repo: 'data-shapes', ref: null, path: 'shacl12-test-suite/' + REPORTS_PATH }
	const query = ref ? `?ref=${encodeURIComponent(ref)}` : ''
	const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}${query}`)
	if (!response.ok) {
		throw new Error(`GitHub API: HTTP ${response.status} for ${owner}/${repo}/${path}${ref ? ` (branch ${ref})` : ''} - use ?reports=a.ttl,b.ttl instead`)
	}
	const files = await response.json()
	return files
		.filter(f => f.type === 'file' && f.name.endsWith('.ttl'))
		.map(f => new URL(f.name, REPORTS_BASE).href)
}


// Loads the implementations (earl:TestSubjects) of an EARL report, with their outcomes by test key
async function loadReport(url) {
	const store = await loadTurtle(url)
	const implementations = new Map()
	const getImplementation = (subject) => {
		if (!implementations.has(subject.value)) {
			implementations.set(subject.value, {
				file: url,
				name: firstLiteral(store, subject, [DOAP + 'name', RDFS + 'label']) || localName(subject.value) || url,
				homepage: firstLiteral(store, subject, [DOAP + 'homepage']) || (subject.termType === 'NamedNode' ? subject.value : null),
				description: firstLiteral(store, subject, [DOAP + 'description', ...DC.map(ns => ns + 'description')]),
				outcomes: new Map(),
				dates: [],
			})
		}
		return implementations.get(subject.value)
	}
	for (const assertion of store.getSubjects(N3.DataFactory.namedNode(EARL + 'test'), null, null)) {
		const test = object(store, assertion, EARL + 'test')
		const subject = object(store, assertion, EARL + 'subject')
		const result = object(store, assertion, EARL + 'result')
		if (!test || !subject) {
			continue
		}
		const implementation = getImplementation(subject)
		const outcome = result ? object(store, result, EARL + 'outcome') : null
		implementation.outcomes.set(testKey(test.value), outcome ? localName(outcome.value) : 'untested')
		const date = result ? firstLiteral(store, result, DC.map(ns => ns + 'date')) : null
		if (date) {
			implementation.dates.push(date)
		}
	}
	return [...implementations.values()]
}


function outcomeCell(outcome) {
	if (!outcome) {
		return el('td', { class: 'outcome nodata' }, 'no data')
	}
	const cls = outcome === 'passed' ? 'passed' : outcome === 'failed' ? 'failed' : 'other'
	return el('td', { class: `outcome ${cls}` }, outcome)
}

function summaryCell(implementation, tests) {
	const reported = tests.filter(t => implementation.outcomes.has(t.key)).length
	if (reported === 0) {
		return el('td', { class: 'percent nodata' }, 'no data')
	}
	const passed = tests.filter(t => implementation.outcomes.get(t.key) === 'passed').length
	const percent = Math.floor(100 * passed / tests.length)
	return el('td', { class: 'percent' }, `${passed} / ${tests.length} (${percent}%)`)
}

function implementationHeader(implementation, index) {
	return el('th', {}, el('a', { href: `#impl-${index}` }, implementation.name))
}

// Groups the tests by the directory of their manifest, keeping the mf:include order between
// groups and the mf:entries order within each group
function groupedTests(tests, groups) {
	const byGroup = new Map([...groups.keys()].map(id => [id, []]))
	for (const test of tests.values()) {
		byGroup.get(test.group).push(test)
	}
	return [...byGroup.entries()]
}


function render(tests, groups, implementations) {
	const content = document.getElementById('content')
	content.replaceChildren()

	const grouped = groupedTests(tests, groups)

	// Implementations
	content.append(el('h2', {}, 'Implementations'))
	if (implementations.length === 0) {
		content.append(el('p', {}, 'No implementation reports were found.'))
	}
	implementations.forEach((implementation, index) => {
		const unknown = [...implementation.outcomes.keys()].filter(key => !tests.has(key)).length
		const rows = [
			['Homepage:', implementation.homepage && safeHref(implementation.homepage)
				? el('a', { href: implementation.homepage }, implementation.homepage) : implementation.homepage],
			['Report:', el('a', { href: implementation.file }, decodeURIComponent(implementation.file.replace(/^.*\//, '')))],
			['Tests Updated:', implementation.dates.length ? implementation.dates.sort().at(-1).substring(0, 10) : null],
			['Description:', implementation.description],
			['Unknown tests:', unknown ? `${unknown} results refer to tests that are not in the test suite` : null],
		].filter(([, value]) => value)
		content.append(el('section', { id: `impl-${index}` },
			el('h3', {}, implementation.name),
			el('table', { class: 'impls' }, rows.map(([label, value]) => el('tr', {}, el('td', {}, label), el('td', {}, value))))))
	})

	// Summary by directory
	content.append(el('h2', {}, 'Summary'))
	content.append(el('div', { class: 'scroll' }, el('table', {},
		el('tr', {}, el('th', {}, 'Directory'), el('th', {}, 'Tests'), implementations.map(implementationHeader)),
		grouped.map(([id, groupTests]) => {
			const label = groups.get(id)?.label
			return el('tr', {},
				el('td', {}, el('a', { href: `#group-${id}` }, id), label ? el('span', { class: 'muted' }, ` (${label})`) : null),
				el('td', { class: 'percent' }, String(groupTests.length)),
				implementations.map(implementation => summaryCell(implementation, groupTests)))
		}))))

	// Controls
	const hidePassed = el('input', { type: 'checkbox', id: 'hide-passed' })
	content.append(el('div', { class: 'controls' }, hidePassed, ' ', el('label', { for: 'hide-passed' }, 'Hide tests that all implementations have passed')))

	// One table per directory
	const allPassedRows = []
	for (const [id, groupTests] of grouped) {
		const label = groups.get(id)?.label
		content.append(el('h2', { id: `group-${id}` }, id, label ? el('span', { class: 'muted' }, ` – ${label}`) : null))
		const rows = groupTests.map(test => {
			const row = el('tr', {},
				el('td', { class: 'file' }, el('a', { href: test.file }, test.key)),
				el('td', { class: 'name', title: test.comment }, test.name),
				el('td', { class: 'type' }, test.type),
				implementations.map(implementation => outcomeCell(implementation.outcomes.get(test.key))))
			if (implementations.length > 0 && implementations.every(i => i.outcomes.get(test.key) === 'passed')) {
				allPassedRows.push(row)
			}
			return row
		})
		content.append(el('div', { class: 'scroll' }, el('table', {},
			el('tr', {}, el('th', {}, 'Test'), el('th', {}, 'Name'), el('th', {}, 'Type'), implementations.map(implementationHeader)),
			el('tr', {}, el('td', { colspan: 3 }, `${groupTests.length} tests`), implementations.map(implementation => summaryCell(implementation, groupTests))),
			rows)))
	}

	hidePassed.addEventListener('change', () => {
		allPassedRows.forEach(row => row.hidden = hidePassed.checked)
	})
}


async function main() {
	const tests = new Map()
	const groups = new Map()
	try {
		await collectTests(ROOT_MANIFEST, tests, groups, new Set())
	}
	catch (ex) {
		const hint = location.protocol === 'file:' ? '\nThis page must be served over HTTP, e.g. with "python3 -m http.server" in the test suite folder.' : ''
		showMessage(`Could not load the test suite: ${ex.message}${hint}`, true)
		document.getElementById('content').replaceChildren()
		return
	}

	progress.setPhase('the list of reports')
	const files = await listReportFiles().catch(ex => {
		showMessage(`Could not list the report files: ${ex.message}`, true)
		return []
	})
	progress.setPhase('the reports')
	const results = await Promise.allSettled(files.map(loadReport))
	const implementations = []
	results.forEach((result, index) => {
		if (result.status === 'fulfilled') {
			implementations.push(...result.value)
		}
		else {
			showMessage(`Could not load ${files[index]}: ${result.reason.message}`, true)
		}
	})
	implementations.sort((a, b) => a.name.localeCompare(b.name))

	render(tests, groups, implementations)
}

main()
