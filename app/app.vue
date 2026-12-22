<script setup lang="ts">
// Applies the saved theme before the page paints, so it doesn't flash.
const themeScript = `(function(){try{var s=JSON.parse(localStorage.getItem("hifz-quraan:settings:v1")||"{}");var t=s.theme;if(t!=="light"&&t!=="sepia"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){}})();`;
useHead({
  titleTemplate: (t?: string) => (t && t !== "Hifz Quraan" ? `${t} · Hifz Quraan` : "Hifz Quraan"),
  script: [{ innerHTML: themeScript, tagPosition: "head" }],
});
</script>

<template>
  <NuxtLayout>
    <NuxtPage :transition="{ name: 'page', mode: 'out-in' }" />
  </NuxtLayout>
</template>
