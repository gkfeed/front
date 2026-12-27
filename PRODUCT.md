# GKFEED

GKFEED is a compact personal feed reader for collecting sources, reviewing new items, and deciding what to keep. It is designed as a quiet, practical alternative to engagement-driven social feeds.

## Current product

- **Authentication:** users sign in with a username and password. Protected pages return unauthenticated users to the sign-in screen; a saved session can be restored, inspected, and signed out.
- **Source management:** users can search their source list, open source details, add a source from only its URL or enter its title and type manually, and delete a source after confirmation.
- **Reader:** authenticated users can read the current set of feed items in two views. **Review** presents one item at a time with Keep and Delete decisions, a remaining count, reset, keyboard controls, feed priority, and fullscreen support. **Scroll** presents all items in pages and retains per-feed priority controls. Items can be ordered newest-first or oldest-first. Manual feed priorities and automatic prioritization can be enabled separately. Automatic prioritization alternates sources, taking one item per source in each round and showing preferred sources first within the round. Manual feed priority defines separate tiers; all items in a higher tier precede lower tiers. Item order is preserved within each source. When automatic prioritization is disabled, items use manual priority followed by the selected item order.

Automatic scores are `0.5 * total / (abs(total) + 4)`, added to the manual priority, where `total` is the weighted sum of decision values for the source. Deleting after viewing is worth +1, Keep −0.5, and deleting before the viewing threshold −1. The threshold in effect is saved with each decision. Legacy deletions without a viewing time are ignored. Each decision has weight `2 ** (-ageDays / 30 - newerSourceReviews / 50)`. Older decisions lose half their weight after 30 days or 50 later decisions for the same source. New decisions include a timestamp; legacy decisions without timestamps fade through later source decisions only. Repeating an unchanged decision does not refresh its weight, unless a quickly deleted item is viewed before the deletion is retried. Scores are recalculated on opening Reader, changing prioritization preferences, and recording decisions. Automatic scores are compared to three decimal places to keep tiny timing differences from reshuffling equivalent sources; manual tiers always take precedence. History remains local to the browser and user, capped at 5000 unique items.

Keep saves the entire source for the current review session, including items arriving during synchronization or after a reload. Only the selected item returns in the revisit round. Reset clears saved sources. Only explicit decisions affect automatic prioritization.

The viewing threshold defaults to 20 seconds of visible card time and can be changed in Reader settings. Deleting before the threshold shows the next item from the same source. At or above the threshold, Reader selects the highest-priority other source. Reader prefetches upcoming cards from the same source and other sources across the loaded queue. If no match is loaded, it immediately advances in queue order while synchronization continues. Reader loads feed types before enabling review actions and offers retry if this lookup fails.
- **Inbox:** users can explicitly add one Inbox, a regular feed that receives items from other users. From Reader, any item can be sent to another user by their numeric user ID with an optional note of up to 500 characters. The recipient must have added an Inbox, whose details show the ID to give to senders. Received items appear in Reader with the sender's ID, date and note, and support the usual Keep, Delete and priority actions. The Inbox itself cannot be deleted. Turning Inbox off in Settings hides the Send button and the Inbox in Create on this device. Items already received stay in Reader.
- **Article reader:** supported article links open in a focused in-app reading dialog with parsed headings, text, lists, quotes, and images. Users can return to the feed or open the original page; unsupported links open the original directly.
- **Live:** the Live page checks enabled Twitch, HLTV and OneFootball providers for active streams and matches. Users can select and play a Twitch stream. Empty and failed checks can be retried.
- **Settings:** users can choose the Reader view and item order, show, blur, or hide supported NSFW sources, include or exclude TikTok items, turn Inbox and sending off, and choose between Catppuccin Latte and Mocha. Reader-specific choices appear while using Reader.
- **Provider previews:** feed cards show available images, video, embeds, and rich provider data. There are tailored experiences for YouTube, TikTok, Twitch, Instagram, VK, Spotify, Matreshka, Sasflix, HLTV, OneFootball, Liquipedia, Reddit, and ordinary web links, with a usable text or original-link fallback when a preview is unavailable.

The user-facing routes are `/`, `/create`, `/feed/:id`, `/reader`, `/live`, `/scores`, `/settings`, and `/login`.

## Product principles

- **Compact:** prioritize scanability and direct actions over decorative UI or administrative clutter.
- **Trustworthy:** use clear states, predictable navigation, explicit confirmation for destructive source changes, and honest fallbacks when remote content fails.
- **Personal:** keep the experience lightweight, calm, and free of gamification.
- **Accessible:** target WCAG AA with semantic controls, keyboard navigation, visible focus, readable contrast, responsive layouts, plain labels, and reduced cognitive load.
