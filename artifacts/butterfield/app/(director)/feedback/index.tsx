import React from 'react';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import FeedbackInbox from '@/components/director/FeedbackInbox';

export default function FeedbackScreen() {
  return (
    <DirectorStandaloneScreen title="Feedback" subtitle="Ratings, comments & order reviews">
      <FeedbackInbox />
    </DirectorStandaloneScreen>
  );
}
