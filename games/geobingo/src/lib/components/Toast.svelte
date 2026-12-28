<script>
  import { toast } from "$lib/js/toast";
</script>

<div class="toast toast-center z-50 pointer-events-none" role="status">
  {#if $toast}
    <div class="alert alert-warning shadow-lg">{$toast}</div>
  {/if}
</div>
