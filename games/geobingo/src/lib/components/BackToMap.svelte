<script>
  // Shown at the bottom of Street View
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import { map } from "$lib/components/Map.svelte";
  import { shortcut } from "$lib/js/shortcut.js";
</script>

<div>
  <button class="btn" use:shortcut={{ code: "Escape" }} on:click={() => $map.map?.getStreetView().setVisible(false)}>
    <ArrowLeftIcon />Back to the map <kbd>Esc</kbd>
  </button>
</div>

<style>
  div {
    padding-bottom: 1.6rem;
    font: 500 1.0625rem/1.4 Schibsted, sans-serif;
  }
</style>
