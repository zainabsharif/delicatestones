// ---- Home page: cart button + approved customer reviews ----
import { isConfigured, loadAllReviews, loadApprovedFeedback, loadProducts, escapeHtml, stars } from './store.js?v=2';
import { initCart } from './cart-ui.js?v=2';

initCart();

const AVATAR_COLORS = [
  'background:var(--gold-light);',
  'background:var(--blush);',
  'background:var(--gold);',
  'background:var(--teal); color:var(--ivory);',
];

async function renderReviews() {
  const row = document.getElementById('reviewsRow');
  if (!isConfigured || !row) return;
  row.innerHTML = '<div class="review-card" role="status"><p class="review-quote">Loading customer reviews…</p></div>';
  try {
    const [reviews, feedbackByProduct, products] = await Promise.all([
      loadAllReviews(),
      loadApprovedFeedback(),
      loadProducts(),
    ]);
    const images = new Map(products.map((p) => [p.id, p.image]));
    const customerReviews = [
      ...reviews.map((review) => ({ ...review, isStarRated: true })),
      ...[...feedbackByProduct.values()].flat().map((feedback) => ({ ...feedback, isStarRated: false })),
    ];
    const sortedReviews = customerReviews.sort((a, b) => {
        const ratingDifference = (b.rating || 0) - (a.rating || 0);
        if (ratingDifference) return ratingDifference;
        const aTime = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
        const bTime = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
        return bTime - aTime;
      });
    row.innerHTML = sortedReviews.length ? sortedReviews.map((r, i) => {
      const img = images.get(r.productId);
      return `
        <div class="review-card">
          ${r.isStarRated
            ? `<div class="review-stars">${stars(r.rating)}</div>`
            : '<div class="review-label">Customer feedback</div>'}
          <p class="review-quote">"${escapeHtml(r.text)}"</p>
          <div class="review-meta">
            <div class="review-avatar" style="${AVATAR_COLORS[i % AVATAR_COLORS.length]}">${escapeHtml(r.name.charAt(0).toUpperCase())}</div>
            <div>
              <div class="review-name">${escapeHtml(r.name)}</div>
              <div class="review-item">
                ${img ? `<img src="${escapeHtml(img)}" alt="">` : ''}
                ${r.isStarRated ? 'Purchased' : 'About'}: ${escapeHtml(r.productName)}
              </div>
            </div>
          </div>
        </div>`;
    }).join('') : `
      <div class="review-card">
        <p class="review-quote">Customer reviews and feedback will appear here after approval. Find a piece in the <a href="collections.html" style="color:var(--gold-dark); text-decoration:underline;">collection</a> and share your thoughts.</p>
      </div>`;
  } catch (err) {
    console.error('Customer reviews failed to load', err);
    row.innerHTML = '<div class="review-card" role="status"><p class="review-quote">Customer reviews could not be loaded right now. Please refresh to try again.</p></div>';
  }
}

renderReviews();
