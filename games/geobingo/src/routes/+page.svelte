<script>
  import { api } from "$lib/js/api";
  import InGame from "$lib/sites/InGame.svelte";
  import Main from "$lib/sites/Main.svelte";
  import Score from "$lib/sites/Score.svelte";
  import Voting from "$lib/sites/Voting.svelte";
</script>

{#if !$api.game || $api.game.currentPhaseString === "lobby"}
  <Main />
{:else if $api.game.currentPhaseString === "ingame"}
  <InGame />
{:else if $api.game.currentPhaseString === "votingphase"}
  <Voting />
{:else if $api.game.currentPhaseString === "score"}
  <Score />
{/if}
