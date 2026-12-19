<!--
  On All tasks: how many steps a day the list asks for — a quiet line, or a
  warning when that is much more or much less than what really gets done.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { judgeLoad, loadOf, loadText, minutesText, pace } from '../lib/load';
  import { app, saveUi, ui } from '../lib/state.svelte';

  const load = $derived(loadOf(app.tasks));
  const realPace = $derived(pace(app.tasks, app.now));
  const verdict = $derived(judgeLoad(load, realPace));

  async function openBreakdown(): Promise<void> {
    ui.tab = 'stats';
    saveUi();
    await tick();
    document.querySelector('[data-needed-title]')?.scrollIntoView({ block: 'start' });
  }
</script>

{#if load > 0}
  {#if verdict === 'fine'}
    <p class="load-line num" data-load-note="fine">
      Asks for about {loadText(load)} steps a day, {minutesText(load)}
    </p>
  {:else}
    <div class="load-note num {verdict}" data-load-note={verdict}>
      <b>{verdict === 'heavy' ? 'More than you usually do' : 'Room for more'}</b>
      This list asks for {loadText(load)} steps a day, about {minutesText(load)}. Lately you do {loadText(
        realPace ?? 0,
      )}.
      {verdict === 'heavy'
        ? 'Make some tasks rarer or smaller to lighten it.'
        : 'You could add tasks, or do some more often.'}
      <div><button class="btn" onclick={openBreakdown}>See what takes them</button></div>
    </div>
  {/if}
{/if}
