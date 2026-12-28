<script>
  import "../app.css";
  import "leaflet/dist/leaflet.css";
  import { onMount } from "svelte";
  import { themeChange } from "theme-change";

  if (!import.meta.env.DEV) console.log = () => {};

  // NOTE: the element that is using one of the theme attributes must be in the DOM on mount
  onMount(() => {
    themeChange(false);
    // 👆 false parameter is required for svelte
  });
</script>

<div class=" min-h-screen w-full flex flex-col justify-stretch">
  <slot />
</div>
