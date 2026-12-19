// Desactivación definitiva de Web Push: cancela la suscripción local y retira el service worker.
(async () => {
  if (!("serviceWorker" in navigator)) return;
  try {
    const base = new URL("./", location.href).href;
    const registrations = await navigator.serviceWorker.getRegistrations();
    for (const registration of registrations) {
      if (!registration.scope.startsWith(base)) continue;
      try {
        const subscription = await registration.pushManager?.getSubscription();
        if (subscription) await subscription.unsubscribe();
      } catch (error) {
        console.info("No se pudo cancelar una suscripción push antigua.", error);
      }
      await registration.unregister();
    }
  } catch (error) {
    console.info("No se pudo retirar el service worker de notificaciones.", error);
  }
})();