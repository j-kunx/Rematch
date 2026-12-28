<script>
  import { api } from "$lib/js/api";
</script>

{#if $api.player}
  <div class="login">
    <h1 class="logo">Geo Bingo</h1>
    <p>There is no round running. Rounds start in a room on Rematch.</p>
    <a class="btn go" href="/" target="_top">Back to Rematch</a>
    <p class="quiet">
      Based on <a class="link" href="https://github.com/s0er3n/GeoBingo.io" target="_blank" rel="noreferrer">GeoBingo.io</a>
      by Sören Michaels, modified for private play.
      <a class="link" href={window.GEOBINGO.sourceUrl} target="_blank" rel="noreferrer">Source code (AGPL-3.0)</a>
    </p>
  </div>
{/if}

<style>
  .login {
    text-align: center;
  }
  .logo {
    color: var(--green-text);
  }
  .btn {
    text-decoration: none;
  }
  .quiet {
    margin-top: 1.5rem;
    font-size: 0.9rem;
  }
</style>
