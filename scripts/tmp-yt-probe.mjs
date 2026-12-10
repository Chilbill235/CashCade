const ids = process.argv.slice(2);
for (const id of ids) {
  const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      console.log(`${res.status} ${id}`);
      continue;
    }
    const data = await res.json();
    console.log(`200 ${id} | ${data.title} | ${data.author_name}`);
  } catch (error) {
    console.log(`ERR ${id} ${error?.message}`);
  }
}
