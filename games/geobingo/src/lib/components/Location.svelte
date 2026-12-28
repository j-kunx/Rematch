<script>
  import { showMap, marker } from "$lib/js/leaflet";
  export let long;
  export let lat;
  function init(node) {
    const map = showMap(node, [lat, long], 13);
    marker([lat, long]).addTo(map);
    return { destroy: () => map.remove() };
  }
</script>

<div style="height:100%" use:init />
