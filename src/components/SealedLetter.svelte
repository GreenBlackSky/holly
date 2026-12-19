<!--
  The sealed letter, handwritten on cream paper: shown on Draft the day on
  the rare day every lamp is lit and the list is done.
-->
<script lang="ts">
  const { day }: { day: number } = $props();
</script>

<div class="letter" data-letter role="note">
  <span class="wax" aria-hidden="true"></span>
  <span class="no">NO. 46 · DAY {day}</span>
  Every lamp in the house is lit tonight. Behind the study wall, a door you never noticed stands open.
  <span class="by">— the room that isn’t on the plan</span>
</div>
