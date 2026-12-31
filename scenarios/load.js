// Parser-time loader preserves synchronous order under file:// and studio preview.
const scenarioLoaderUrl = new URL(document.currentScript.src, document.baseURI);
const scenarioToken = scenarioLoaderUrl.searchParams.get('studio');
const scenarioQuery = scenarioToken ? '?studio=' + encodeURIComponent(scenarioToken) : '';
document.write('<script src="scenarios/live.js' + scenarioQuery + '"><\/script>');
for (const id of globalThis.scenarioIds) {
 const query = id === 'hanzhong-donghan' ? (scenarioQuery ? scenarioQuery + '&' : '?') + 'v=hzpublished1' : scenarioQuery;
 document.write('<script src="scenarios/' + encodeURIComponent(id) + '.js' + query + '"><\/script>');
}
