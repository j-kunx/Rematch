<script>
  // Shown at the bottom of the map
  import EyeIcon from "@lucide/svelte/icons/eye";
  import { map } from "$lib/components/Map.svelte";
  import { shortcut } from "$lib/js/shortcut.js";

  export let onlyOfficialCoverage;

  const canEnter = localStorage.getItem("click") || onlyOfficialCoverage;
  const enter = () => {
    if (!$map.map || !$map.pano) return;
    $map.sv.setPano($map.pano);
    $map.sv.setVisible(true);
  };

  let layer;
  let showing = false;
  const switchCoverage = () => {
    if (!$map.map) return;
    layer ??= new google.maps.StreetViewCoverageLayer();
    showing = !showing;
    layer.setMap(showing ? $map.map : null);
  };
</script>

<div>
  {#if canEnter}
    <button class="btn go" use:shortcut={{ code: "Space" }} on:click={enter}>Enter Street View <kbd>Space</kbd></button>
  {/if}
  <button class="btn" on:click={switchCoverage}>
    <EyeIcon />{showing ? "Hide" : "Show"} Street View roads
  </button>
</div>

<style>
  div {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.7rem;
    padding: 0 1rem 1.6rem;
    font: 500 1.0625rem/1.4 Schibsted, sans-serif;
  }
</style>
