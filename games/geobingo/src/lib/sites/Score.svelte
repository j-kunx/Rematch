<script>
  import CheckIcon from "@lucide/svelte/icons/check";
  import ExternalLinkIcon from "@lucide/svelte/icons/external-link";
  import Face from "$lib/components/Face.svelte";
  import Person from "$lib/components/Person.svelte";
  import { api } from "$lib/js/api";
  import { capitalize, joinNames, mapsUrl } from "$lib/js/format";

  $: phase = $api.game.currentPhase;
  $: ({ score, oldScore, captures, words } = phase);
  $: isHost = $api.isHost;

  // Everyone in the round, also without points
  $: results = phase.players
    .map((player) => {
      const total = score[player.id]?.points ?? 0;
      return { player, total, round: total - (oldScore[player.id]?.points ?? 0) };
    })
    .sort((a, b) => b.round - a.round || b.total - a.total);
  $: best = results[0]?.round ?? 0;
  $: winners = best > 0 ? results.filter((result) => result.round === best).map((result) => result.player) : [];
  $: laterRound = Object.keys(oldScore).length > 0;

  let byTotal = false;
  $: points = byTotal ? "total" : "round";
  $: ranking = results
    .toSorted((a, b) => b[points] - a[points])
    .map((result, _i, all) => ({ ...result, rank: 1 + all.filter((other) => other[points] > result[points]).length }));

  $: finds = words.map(({ word }, i) => ({
    word: capitalize(word),
    captures: captures.filter((capture) => capture.word === i),
  }));

  // Quotes every cell, and stops spreadsheets from running a name like "=1+1" as a formula.
  const cell = (value) => {
    const text = String(value);
    return `"${(/^[=+\-@\t]/.test(text) ? "'" + text : text).replaceAll('"', '""')}"`;
  };
  function download() {
    const rows = [
      ["word", "player name", "removed", "url"],
      ...captures.map((capture) => [words[capture.word].word, capture.player.name, capture.removed, mapsUrl(capture.pano)]),
    ];
    const csv = "\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `Geo Bingo ${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
</script>

<div class="page">
  <div class="cols">
    <main>
      <div class="story">
        <div class="text">
          <h1>Final scores</h1>
          {#if isHost && captures.length}
            <p>Something counted wrong? <button class="link" on:click={() => phase.backToGameOver()}>Go back to the photos</button></p>
          {/if}
        </div>
        <div class="action">
          {#if isHost}
            <button class="btn go" on:click={() => phase.goToLobby()}>Back to lobby</button>
          {:else}
            <p class="wait">Waiting for {phase.host.name} to go on</p>
          {/if}
        </div>
      </div>

      <div class="head">
        <h2>What everyone found</h2>
        <button class="link" on:click={download}>Save as CSV</button>
      </div>
      <ul class="finds">
        {#each finds as { word, captures }}
          <li>
            <span class="thing">{word}</span>
            <span class="finders">
              {#each captures as capture}
                <a class:removed={capture.removed} href={mapsUrl(capture.pano)} target="_blank" rel="noreferrer" title="Open in Google Maps">
                  <Face avatar={capture.player.avatar} size="1.7rem" />
                  <span class="who">{capture.player.name}</span>
                  {#if capture.removed}<small>Removed</small>{:else if capture.extrapoint}<b>+2</b>{:else}<CheckIcon />{/if}
                  <ExternalLinkIcon class="out" />
                </a>
              {:else}
                <span class="quiet">Nobody found this</span>
              {/each}
            </span>
          </li>
        {/each}
      </ul>
    </main>

    <aside class="ticket">
      <div class="stub">
        {#if winners.length}
          <p>{winners.length > 1 ? "Winners" : "Winner"} of this round</p>
          <div class="podium">
            {#each winners.slice(0, 3) as player (player.id)}
              <Face avatar={player.avatar} size={winners.length > 1 ? "5rem" : "8.5rem"} />
            {/each}
          </div>
          <div class="winner" class:long={winners.length > 1}>{joinNames(winners.map((player) => player.name))}</div>
        {:else}
          <div class="winner">Nobody scored</div>
        {/if}
      </div>
      <div class="seats">
        <div class="head">
          <h2>{byTotal ? "All rounds" : laterRound ? "This round" : "Points"}</h2>
          {#if laterRound}
            <button class="link" on:click={() => (byTotal = !byTotal)}>{byTotal ? "Show this round" : "Show all rounds"}</button>
          {/if}
        </div>
        <ol>
          {#each ranking as result (result.player.id)}
            <li>
              <span class="rank">{result.rank}</span>
              <Person player={result.player} />
              <b>{result[points]}</b>
            </li>
          {/each}
        </ol>
      </div>
    </aside>
  </div>
</div>

<style>
  .page {
    max-width: 76rem;
    margin: auto;
  }
  .story {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.7rem 2rem;
    margin: 0.4rem 0 1.8rem;
  }
  .text p {
    max-width: 27rem;
    margin-top: 0.2rem;
    color: var(--soft);
  }
  .wait {
    max-width: 17rem;
    font-size: 1.1rem;
    font-weight: 700;
    text-align: right;
    overflow-wrap: anywhere;
  }
  p .link {
    color: var(--ink);
    min-height: 0;
  }
  .finds li {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: center;
    gap: 0.4rem 1rem;
    min-height: 3.25rem;
    padding: 0.5rem 0;
  }
  .finds {
    margin-top: 0.4rem;
  }
  .finds li + li {
    border-top: 1px solid var(--panel);
  }
  .thing {
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .finders {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  a {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    max-width: 100%;
    min-height: 2.4rem;
    padding: 0.2rem 0.7rem 0.2rem 0.4rem;
    border-radius: 9px;
    background: var(--panel);
    color: inherit;
    font-weight: 600;
    text-decoration: none;
  }
  a:hover {
    background: color-mix(in srgb, var(--panel), #fff 14%);
  }
  a :global(.lucide) {
    width: 1rem;
    color: var(--green-text);
  }
  a :global(.out) {
    width: 0.9rem;
    color: var(--soft);
  }
  a b {
    color: var(--green-text);
  }
  a small {
    color: var(--soft);
  }
  .removed .who {
    color: var(--soft);
    text-decoration: line-through;
  }
  .who {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .stub {
    display: block;
    text-align: center;
  }
  .podium {
    display: flex;
    justify-content: center;
    margin: 0.5rem 0 0.3rem;
    /* A lighter hill behind the winners. It ends above the name, which needs the darker green. */
    background: radial-gradient(50% 100% at 50% 100%, var(--green-light) 99.5%, #0000);
  }
  .winner {
    font: 2rem/1.1 Bagel, sans-serif;
    overflow-wrap: anywhere;
  }
  .long {
    font-size: 1.5rem;
  }
  .seats h2 {
    margin-bottom: 0.6rem;
  }
  ol {
    padding: 0;
    list-style: none;
  }
  ol li {
    display: grid;
    grid-template-columns: 1.2rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.6rem;
    padding: 0.35rem 0;
  }
  .rank {
    color: var(--soft);
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }
  ol b {
    font: 1.7rem/1 Bagel, sans-serif;
  }
  @media (max-width: 860px) {
    /* Room for the button that stays at the bottom */
    .page {
      padding-bottom: calc(6rem + env(safe-area-inset-bottom));
    }
    .story {
      display: block;
      margin: 1.2rem 0 1.5rem;
    }
    .action {
      position: fixed;
      z-index: 2;
      inset: auto 0 0;
      padding: 0.7rem 1.1rem calc(0.9rem + env(safe-area-inset-bottom));
      background: var(--page);
    }
    .action .go {
      width: 100%;
    }
    .wait {
      max-width: none;
      text-align: center;
    }
    .finds li {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
