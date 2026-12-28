<script lang="ts">
  import Profile from "$lib/components/Profile.svelte";
  import ThemePicker from "$lib/components/ThemePicker.svelte";
  import { Lobby as L } from "$lib/js/NormalGame";
  import {
    LockIcon,
    UnlockIcon,
    ShuffleIcon,
    TrashIcon,
  } from "$lib/icons";
  import { onDestroy } from "svelte";
  import Footer from "$lib/components/Footer.svelte";
  import { api } from "$lib/js/api";
  import RegionSelector from "$lib/components/RegionSelector.svelte";

  $: lobby =
    $api.game.currentPhase instanceof L
      ? $api.game.currentPhase
      : undefined;

  let lockedWords = [];
  const countryEnabled = window.GEOBINGO.regions;
  let customWord = "";

  function handleCustomWord() {
    lobby.addCustomWord(customWord);
    customWord = "";
  }

  let words = api.game.currentPhase.words;
  let typing = false;
  let oldTimeout = [];
  let unsubscribe = api.subscribe((c) => {
    if (!typing && c?.game?.currentPhase) {
      words = c.game.currentPhase.words;
    }
  });

  const makeIsLockedWordObj = () => {
    let res = {};
    for (let index = 0; index < words.length; index++) {
      res[index] = lockedWords.includes(index);
    }
    return res;
  };
  let isLockedWord = makeIsLockedWordObj();

  onDestroy(() => unsubscribe());
  $: isHost = $api.isHost;
  let selectRegion = false;
</script>

<div class="flex flex-col justify-center items-center w-full h-full px-2 pt-4">
  <div class="grid gap-5 m-0 lg:grid-cols-2">
    <div>
      <div class="card bg-base-100 bordered shadow-lg">
        <div class="card-body">
          <h3 class="card-title flex flex-wrap">
            Words {words.length}
            {#if isHost}
              <button
                class="btn btn-secondary"
                on:click={() => lobby.newRandomWords(lockedWords)}
                >randomize all words</button
              >
            {/if}
          </h3>
          <ul>
            {#each words.map((word) => {
              return { word: word?.word
                    ?.charAt(0)
                    ?.toUpperCase() + word?.word?.slice(1) };
            }) as word, i}
              <li name={word.word} class="mb-5">
                <div
                  class={`grid ${
                    isHost ? "grid-cols-2" : ""
                  } gap-5 md:flex w-full`}
                >
                  {#if isHost}
                    <div
                      class="tooltip tooltip-right"
                      data-tip="lock this word"
                    >
                      <button
                        class="btn btn-ghost text-xl"
                        on:click={() => {
                          lockedWords.includes(i)
                            ? (lockedWords = lockedWords.filter(
                                (w) => w !== i
                              ))
                            : lockedWords.push(i);
                          isLockedWord = makeIsLockedWordObj();
                        }}
                      >
                        {#if isLockedWord[i]}<LockIcon
                            size="1em"
                          />{:else}<UnlockIcon size="1em" />{/if}</button
                      >
                    </div>
                  {/if}
                  <input
                    type="text"
                    disabled={!isHost || isLockedWord[i]}
                    on:keyup={(e) => {
                      typing = true;
                      if (oldTimeout[i]) {
                        clearTimeout(oldTimeout[i]);
                      }
                      oldTimeout[i] = setTimeout(() => {
                        typing = false;
                        api.game.currentPhase.changeWord(e.target.value, i);
                      }, 1000);
                    }}
                    placeholder="Word"
                    class="input uppercase select-auto col-span-2 input-primary rounded input-bordered w-full"
                    id={i}
                    value={word.word}
                  />

                  {#if isHost}
                    <div class="tooltip" data-tip="get a random new word">
                      <button
                        class="btn btn-secondary"
                        on:click={() => lobby.newRandomWord(i)}
                        disabled={isLockedWord[i]}
                        ><ShuffleIcon size="1em" /></button
                      >
                    </div>

                    <div
                      class="tooltip tooltip-left"
                      data-tip="delete this word"
                    >
                      <button
                        class="btn btn-warning"
                        on:click={() => {
                          lobby.deleteWord(i);
                          lockedWords = lockedWords.filter((w) => w !== i);
                          lockedWords = lockedWords.map((w) => {
                            if (w > i) {
                              w = w - 1;
                            }
                            return w;
                          });
                          isLockedWord = makeIsLockedWordObj();
                        }}
                        disabled={isLockedWord[i]}
                        ><TrashIcon size="1em" /></button
                      >
                    </div>
                  {/if}
                </div>
              </li>
            {/each}
            {#if isHost}
              <li class="flex my-2 place-items-center items-center">
                <button
                  class="btn btn-primary w-full"
                  on:click={() => lobby.addWord()}>add word</button
                >
              </li>
              <li>
                <label
                  for="my-modal-2"
                  class="btn btn-secondary modal-button w-full"
                >
                  add custom word
                </label>
                <input type="checkbox" id="my-modal-2" class="modal-toggle" />
                <div class="modal">
                  <div class="modal-box">
                    <p>add a custom word (use ; for multiple words)</p>
                    <div class="mt-5 form-control">
                      <div class="relative">
                        <input
                          type="text"
                          bind:value={customWord}
                          on:keydown={(e) => {
                            if (e.key === "Enter") {
                              handleCustomWord();
                            }
                          }}
                          placeholder="custom word"
                          class="w-full input select-auto input-primary input-bordered"
                        />
                        <button
                          on:click={handleCustomWord}
                          class="absolute top-0 right-0 rounded-l-none btn btn-primary"
                        >
                          add
                        </button>
                      </div>
                    </div>
                    <div class="modal-action">
                      <label for="my-modal-2" class="btn">Close</label>
                    </div>
                  </div>
                </div>
              </li>
            {/if}
          </ul>
        </div>
      </div>
    </div>
    <div>
      <div class="grid">
        <div class="card bg-base-100 bordered shadow-lg">
          <div class="card-body">
            <h3 class="card-title">Game</h3>

            <div class="grid gap-y-5">
              <div class="label">{lobby?.time} min</div>
              <input
                disabled={!isHost}
                type="range"
                max="60"
                min="1"
                on:input={(e) => {
                  api.game.settings.changeTime(e.target.value);
                }}
                bind:value={$api.game.currentPhase.time}
                class="range range-primary"
              />
              <div>
                {#if countryEnabled}
                  {#if isHost}
                    {#if $api.game.currentPhase?.restriction === null}
                      {#if selectRegion}
                        <RegionSelector />
                      {:else}
                        <div
                          class="btn"
                          on:click={() => {
                            selectRegion = true;
                          }}
                        >
                          restrict the region of the submissions
                        </div>
                      {/if}
                    {:else}
                      <span class="font-bold"
                        >{$api.game.currentPhase?.restriction?.key}</span
                      >:
                      {$api.game.currentPhase.restriction.val
                        ? $api.game.currentPhase.restriction.val
                        : "no " + $api.game.currentPhase.restriction.key}
                      <div
                        class="btn"
                        on:click={() => {
                          selectRegion = false;
                          api.game?.settings?.changeRestriction(null);
                        }}
                      >
                        remove country restriction
                      </div>
                    {/if}
                  {/if}
                {/if}
              </div>
            </div>
            <div class="form-control">
              <label class="mt-4 font-bold">settings</label>
              <label class="cursor-pointer label">
                <span class="label-text">switch words to the right</span>
                <input
                  type="checkbox"
                  on:click={() => {
                    localStorage.getItem("switch")
                      ? localStorage.removeItem("switch")
                      : localStorage.setItem("switch", "1");
                  }}
                  checked={localStorage.getItem("switch")}
                  class="toggle"
                />
              </label>
              <label class="cursor-pointer label">
                <span class="label-text">hide ingame player scores</span>
                <input
                  type="checkbox"
                  on:click={() => {
                    localStorage.getItem("hide")
                      ? localStorage.removeItem("hide")
                      : localStorage.setItem("hide", "1");
                  }}
                  checked={localStorage.getItem("hide")}
                  class="toggle"
                />
              </label>
              <label class="cursor-pointer label">
                <span class="label-text"
                  >enable click to enter street view <br /> (much higher api
                  cost)</span
                >
                <input
                  type="checkbox"
                  on:click={() => {
                    localStorage.getItem("click")
                      ? localStorage.removeItem("click")
                      : localStorage.setItem("click", "1");
                  }}
                  checked={localStorage.getItem("click")}
                  class="toggle"
                />
              </label>
              <label class="cursor-pointer label">
                <span class="label-text">dark map</span>
                <input
                  type="checkbox"
                  on:click={() => {
                    localStorage.getItem("darkMap")
                      ? localStorage.removeItem("darkMap")
                      : localStorage.setItem("darkMap", "1");
                  }}
                  checked={localStorage.getItem("darkMap")}
                  class="toggle"
                />
              </label>
              {#if isHost}
                <label class="cursor-pointer label">
                  <span class="label-text">only official Street View</span>
                  <input
                    type="checkbox"
                    on:click={() =>
                      api.game.settings.switchOnlyOfficialCoverage(
                        !$api.game.currentPhase.onlyOfficialCoverage
                      )}
                    checked={$api.game.currentPhase.onlyOfficialCoverage}
                    class="toggle"
                  />
                </label>
                <label class="cursor-pointer label">
                  <span class="label-text">language of random words</span>
                  <select
                    class="select select-bordered"
                    on:change={(e) =>
                      api.game.settings.changeLang(e.currentTarget.value)}
                  >
                    <option value="" disabled selected>choose</option>
                    <option value="en">English</option>
                    <option value="de">Deutsch</option>
                  </select>
                </label>
                <label class="cursor-pointer label">
                  <span class="label-text"
                    >don't show players in voting phase</span
                  >
                  <input
                    type="checkbox"
                    on:click={() =>
                      api.game.settings.switchAnonVoting(
                        !$api.game.currentPhase.anonVoting
                      )}
                    checked={$api.game.currentPhase.anonVoting}
                    class="toggle"
                  />
                </label>
              {/if}

              <label class="cursor-pointer label">
                <span class="label-text">toggle theme</span>
                <div><ThemePicker /></div>
              </label>
            </div>

            <button
              disabled={!isHost}
              class="btn btn-success my-2"
              on:click={() => api.game.currentPhase.startGame()}
              >start game</button
            >
          </div>
        </div>
        <div
          class=" flex justify-center items-center mt-4 card bg-base-100 bordered shadow-lg h-full"
        >
          <h3 class="pt-2 card-title">Players</h3>
          <ul>
            {#each $api.game.currentPhase.players as player}
              <li class="my-2">
                <div class="flex">
                  <div
                    class="text-center flex justify-center items-center w-6 font-bold text-xl"
                  >
                    {api.game.currentPhase.score[player.id]?.points ?? 0}
                  </div>
                  <Profile {player} />
                </div>
              </li>
            {/each}
          </ul>
          <div class="card-body" />
        </div>
      </div>
    </div>
  </div>
</div>

<div class="mt-10">
  <Footer />
</div>
