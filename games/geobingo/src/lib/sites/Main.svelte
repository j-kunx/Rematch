<script>
  import { api } from "$lib/js/api";
</script>

<div class="flex-1 flex flex-col justify-center items-center p-2">
  {#if $api.player}
    <div class="p-6 text-center shadow-lg bg-base-100 rounded-box">
      <p>This round of GeoBingo is over or was not started from a room.</p>
      <a href="/" target="_top" class="btn btn-primary mt-4">Back to Rematch</a>
    </div>
  {/if}
</div>
