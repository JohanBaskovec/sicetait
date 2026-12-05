<script lang="ts">
  let { count, max = 3 }: { count: number; max?: number } = $props();
</script>

<span class="stars" aria-label="{count} étoile{count > 1 ? 's' : ''}"
  >{"★".repeat(count)}<span class="off">{"☆".repeat(Math.max(0, max - count))}</span></span
>

<style>
  .off {
    opacity: 0.35;
  }
</style>
