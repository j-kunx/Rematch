<script context="module">
  import { writable } from "svelte/store";

  let resolver;
  let loaded = new Promise((resolve) => (resolver = resolve));
  export const loadGoogleMaps = writable(loaded);
  export const load = writable(false);
</script>

<script>
  window.initMap = function () {
    load.set(true);
    resolver();
  };
</script>

<svelte:head>
  {#if !$load}
    <script
      async
      src={`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
        window.GEOBINGO.mapsKey
      )}&language=en&loading=async&callback=initMap`}
    >
    </script>
  {/if}
</svelte:head>
