// Load an outside script once (Google sign-in, Razorpay checkout)
const loading = new Map();

export function loadScript(src) {
  if (loading.has(src)) return loading.get(src);
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading.delete(src); // allow a retry
      script.remove();
      reject(new Error(`Could not load ${src}`));
    };
    document.head.appendChild(script);
  });
  loading.set(src, promise);
  return promise;
}
