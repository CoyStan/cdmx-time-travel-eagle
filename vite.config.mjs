// The single-file player has no remote assets and builds with configFile: false.
// Only the web edition's city asset reader needs a network retry policy.
export default {
  plugins: [{
    name: 'city-asset-requests',
    transform(code, id) {
      if (!id.endsWith('/src/native/assets.js')) return
      return {code: "import {fetchAsset as fetch} from './fetch-asset.js'\n" + code, map: null}
    }
  }]
}
