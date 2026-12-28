<script>
  import socket from "$lib/js/socket";
  import { showMap } from "$lib/js/leaflet";

  import { api } from "$lib/js/api";
  let data = [];
  function init(node) {
    const map = showMap(node, [0, 0], 1);

    map.on("click", async (e) => {
      selected = true;
      socket.emit("getRegion", e.latlng.lat, e.latlng.wrap().lng, (d) => {
        data = Object.entries(d);
      });
    });
  }
  let selected = false;
</script>

<div class="w-full font-bold">
  select the region you want to have it restricted to:
</div>
{#if selected && data.length === 0}
  <p>Looking up the region. If nothing appears, close this and try again.</p>
{/if}
{#if !selected}
  <div class="h-96 w-full" use:init />
{/if}
<table class="table flex flex-col w-full">
  <tbody>
  {#each data as [key, value]}
    <tr
      class="flex p-2 flex-col md:flex-row flex-wrap justify-between items-center w-full h-full"
    >
      <td class="font-bold md:w-12">{key}:</td>
      <td>{value ? value : "no " + key}</td>
      <td
        class="btn"
        on:click={() => {
          $api.game.settings.changeRestriction({
            key,
            val: value,
          });
        }}>select</td
      >
    </tr>
  {/each}
  </tbody>
</table>
