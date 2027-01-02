// Parser-time loader preserves synchronous order under file:// and studio preview.
const scenarioLoaderUrl = new URL(document.currentScript.src, document.baseURI);
const scenarioToken = scenarioLoaderUrl.searchParams.get('studio');
const scenarioVersion = scenarioLoaderUrl.searchParams.get('v') || Date.now().toString(36);
const scenarioQuery = '?v=' + encodeURIComponent(scenarioVersion) + (scenarioToken ? '&studio=' + encodeURIComponent(scenarioToken) : '');
document.write('<script src="scenarios/live.js' + scenarioQuery + '"><\/script>');
for (const id of globalThis.scenarioIds) {
 const query = scenarioQuery;
 document.write('<script src="scenarios/' + encodeURIComponent(id) + '.js' + query + '"><\/script>');
}
