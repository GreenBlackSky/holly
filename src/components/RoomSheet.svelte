<!--
  A room's details, from the plan editor: what kind of room it is, its name
  and its furniture. Choosing a kind suggests the name (when the name is
  empty or still another kind's name) and ticks that kind's furniture; any
  piece can be ticked or left out. Takes over the page, like the task form.
-->
<script module lang="ts">
  import type { PieceId } from '../lib/plan/furniture';

  export interface RoomDetails {
    name: string;
    type: string;
    furniture: PieceId[];
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { isTypeName, PIECE_IDS, PIECES, ROOM_TYPES, roomType } from '../lib/plan/furniture';

  const {
    start,
    isNew,
    onDone,
  }: {
    start: RoomDetails;
    isNew: boolean;
    /** the details chosen, or null when cancelled */
    onDone: (details: RoomDetails | null) => void;
  } = $props();

  let type = $state(untrack(() => start.type));
  let name = $state(untrack(() => start.name));
  let ticked = $state<PieceId[]>(untrack(() => [...start.furniture]));
  const suggested = $derived(roomType(type).furniture);
  /* pieces from other kinds of room; open from the start if one is ticked */
  let showOthers = $state(
    untrack(() => start.furniture.some((id) => !roomType(start.type).furniture.includes(id))),
  );
  const others = $derived(PIECE_IDS.filter((id) => !suggested.includes(id)));
  const placeholder = $derived(type === 'other' ? 'Pantry' : roomType(type).name);

  function chooseType(id: string): void {
    const next = roomType(id);
    if ((!name.trim() || isTypeName(name)) && next.id !== 'other') {
      name = next.name;
    }
    type = id;
    ticked = [...next.furniture];
  }

  function toggle(id: PieceId): void {
    ticked = ticked.includes(id) ? ticked.filter((other) => other !== id) : [...ticked, id];
  }

  function save(): void {
    const fallback = type === 'other' ? 'Room' : roomType(type).name;
    onDone({
      name: name.trim() || fallback,
      type,
      furniture: PIECE_IDS.filter((id) => ticked.includes(id)),
    });
  }
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') {
      onDone(null);
    }
  }}
/>

{#snippet pieceList(ids: PieceId[])}
  <div class="piece-list">
    {#each ids as id (id)}
      <label class="piece-pick">
        <input
          type="checkbox"
          data-piece={id}
          checked={ticked.includes(id)}
          onchange={() => toggle(id)}
        />
        {PIECES[id].name}
      </label>
    {/each}
  </div>
{/snippet}

<div class="scrim">
  <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="room-title">
    <h2 id="room-title">{isNew ? 'New room' : start.name}</h2>
    <div class="field">
      <span class="lbl">Kind of room</span>
      <div class="room-types" role="group" aria-label="Kind of room">
        {#each ROOM_TYPES as option (option.id)}
          <button
            type="button"
            class="pbtn"
            class:on={type === option.id}
            data-type={option.id}
            aria-pressed={type === option.id}
            onclick={() => chooseType(option.id)}>{option.name}</button
          >
        {/each}
      </div>
    </div>
    <div class="field">
      <label for="r-name">Name</label>
      <input id="r-name" bind:value={name} {placeholder} autocomplete="off" />
    </div>
    <div class="field">
      <span class="lbl">Furniture</span>
      {#if suggested.length}
        {@render pieceList(suggested)}
      {:else}
        <span class="hint">Nothing is suggested for this kind of room.</span>
      {/if}
      <button
        type="button"
        class="btn more-pieces"
        id="r-more"
        aria-expanded={showOthers}
        onclick={() => (showOthers = !showOthers)}
        >{showOthers ? 'Fewer pieces' : 'More pieces…'}</button
      >
      {#if showOthers}
        {@render pieceList(others)}
      {/if}
      <span class="hint"
        >The pieces are fitted into the room on the plan. Any that don't fit are left out.</span
      >
    </div>
    <div class="actions">
      <button class="btn primary grow" id="r-save" onclick={save}
        >{isNew ? 'Add room' : 'Save'}</button
      >
      <button class="btn" id="r-cancel" onclick={() => onDone(null)}>Cancel</button>
    </div>
  </div>
</div>
