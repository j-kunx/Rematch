<script>
  import Footer from "$lib/components/Footer.svelte";
  import { api } from "$lib/js/api";
  import GameOver from "$lib/sites/GameOver.svelte";
  import InGame from "$lib/sites/InGame.svelte";
  import Lobby from "$lib/sites/Lobby.svelte";
  import Main from "$lib/sites/Main.svelte";
  import Score from "$lib/sites/Score.svelte";
</script>

{#if !$api.game}
  <Main />
  <Footer />
{:else}
  {#if $api.game.currentPhaseString === "lobby"}
    <Lobby />
  {:else if $api.game.currentPhaseString === "ingame"}
    <InGame />
  {:else if $api.game.currentPhaseString === "votingphase"}
    <GameOver />
  {:else if $api.game.currentPhaseString === "score"}
    <Score />
  {/if}
{/if}
