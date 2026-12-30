// Тонкая обёртка для хостинга статики на Sites: все запросы отдаёт каталог dist/.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
