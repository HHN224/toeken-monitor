# Price usage at event time

API-Equivalent Cost is calculated with the versioned price entry effective when a Usage Event occurred, so historical charts do not change silently when public prices are updated. The applied price identity is retained, an unmatched model or interval produces an unknown cost rather than zero or a guess, and an explicit current-price revaluation may be shown separately without replacing the event-time estimate.
