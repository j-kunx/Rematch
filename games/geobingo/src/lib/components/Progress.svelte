<script>
  // How many words everyone has found so far
  import Person from "./Person.svelte";
  import { api } from "$lib/js/api";

  let right = !localStorage.getItem("switch");

  function count(captures = []) {
    const people = new Map();
    for (const { player } of captures) {
      const entry = people.get(player.id) ?? { player, found: 0 };
      entry.found++;
      people.set(player.id, entry);
    }
    return [...people.values()].sort((a, b) => b.found - a.found);
  }
  $: people = count($api.game?.currentPhase.captures);
</script>

{#if people.length}
  <ul class:right aria-label="Words found">
    {#each people as { player, found } (player.id)}
      <li><Person {player} size="2.1rem" /><b>{found}</b></li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    position: absolute;
    z-index: 1;
    top: 1rem;
    left: 1rem;
    max-width: 15rem;
    max-height: calc(100dvh - 6rem);
    padding: 0.5rem 0.9rem;
    overflow: auto;
    border-radius: 12px;
    background: var(--panel);
    box-shadow: 0 2px 5px #0000004d;
  }
  .right {
    right: 1rem;
    left: auto;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.2rem;
    padding: 0.25rem 0;
  }
  b {
    font: 1.4rem/1 Bagel, sans-serif;
  }
  @media (max-width: 860px) {
    ul {
      display: none;
    }
  }
</style>
