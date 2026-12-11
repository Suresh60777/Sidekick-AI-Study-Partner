const vaguePatterns = [
  /\b(help|assist)\s+(me|us)\b/i,
  /\b(i|we)\s+(need|want)\s+(help|guidance)\b/i,
  /\b(can|could|would)\s+(you|we)\b/i,
  /\b(not sure|unsure|don.?t know)\b/i
];

const actionPatterns = /\b(learn|study|prepare|plan|practice|build|create|understand|improve|decide|choose|review|solve|write|develop|master)\b/i;

export function isVagueRequest(message) {
  const text = message.trim();
  return text.length < 20 || (!actionPatterns.test(text) && text.split(/\s+/).length < 8) ||
    vaguePatterns.some(pattern => pattern.test(text)) && !/\b(for|about|with|on|to)\s+[a-z0-9]/i.test(text);
}

export function derivePreferenceUpdates(requestedChange) {
  const text = requestedChange.toLowerCase();
  const updates = {};
  const notes = [];

  if (/short|concise|brief|less detail|quick/.test(text)) {
    updates.preferred_detail_level = 'concise';
    notes.push('concise responses');
  } else if (/detailed|thorough|more detail|in-depth/.test(text)) {
    updates.preferred_detail_level = 'detailed';
    notes.push('detailed responses');
  }

  if (/hands.?on|practice|exercise|doing|build something/.test(text)) {
    updates.learning_style = 'hands-on practice with examples';
    notes.push('hands-on practice');
  } else if (/example|visual|diagram|analogy/.test(text)) {
    updates.learning_style = 'examples and visual explanations';
    notes.push('examples and visual explanations');
  }

  if (/step.?by.?step|one step|check.?in|small steps/.test(text)) {
    updates.working_style = 'step-by-step with a check-in after each stage';
    notes.push('step-by-step check-ins');
  }

  if (/direct|to the point|no fluff|plain language|no jargon/.test(text)) {
    updates.communication_style = 'direct, clear and jargon-free';
    notes.push('direct, clear communication');
  } else if (/encourage|supportive|gentle/.test(text)) {
    updates.communication_style = 'supportive and encouraging';
    notes.push('supportive communication');
  }

  return { updates, notes };
}

export function nextStage(currentStage, message) {
  const text = message.toLowerCase();
  if (/\b(done|finished|completed|got it|understood)\b/.test(text) && currentStage === 'practice') return 'review';
  if (/\b(start|begin|ready|first step|let.?s do|show me)\b/.test(text) && currentStage === 'plan') return 'practice';
  if (/\b(next topic|next goal|another goal|new goal)\b/.test(text) && currentStage === 'review') return 'plan';
  return currentStage;
}

export function buildAssistantReply({ message, profile, session, recentFeedback = [] }) {
  const preferenceSummary = profile.adaptation_summary || 'No explicit preferences have been learned yet.';
  const memoryLine = session.session_number > 1
    ? `Session ${session.session_number} memory: ${preferenceSummary}`
    : 'This is our first session together, so I will confirm the goal before proposing a plan.';

  if (isVagueRequest(message)) {
    return `${memoryLine}\n\nBefore I assume, what outcome would make this useful for you? For example, is your priority to learn a topic, prepare for an interview, make a plan, or decide between options? Please include the topic or decision in your answer.`;
  }

  if (session.stage === 'clarify') {
    return `${memoryLine}\n\nI’ll guide this in three stages:\n1. Clarify: ${message}\n2. Practice: one concrete exercise or decision at a time\n3. Review: check what worked and adjust\n\nFirst, what constraint matters most—your available time, current skill level, or a deadline?`;
  }

  if (session.stage === 'plan') {
    return `${memoryLine}\n\nHere is a practical plan for “${session.goal}”:\n• Stage 1 — establish the baseline and the smallest useful outcome\n• Stage 2 — practise one focused task and check the result\n• Stage 3 — review evidence and choose the next adjustment\n\nReady to begin Stage 2? Reply “start” and I’ll give you one concrete first task.`;
  }

  if (session.stage === 'practice') {
    const recentNote = recentFeedback[0]?.what_did_not_work
      ? ` I’ll also avoid the earlier issue: ${recentFeedback[0].what_did_not_work}.`
      : '';
    return `${memoryLine}\n\nYour first practice task for “${session.goal}” is to complete one small, observable attempt without looking for a perfect answer.${recentNote}\n\nAfter you finish, send the result or where you got stuck. I’ll review it with you and then move to the review stage.`;
  }

  return `${memoryLine}\n\nLet’s review “${session.goal}”. What was easiest, what remained difficult, and what result did you produce?\n\nI’ll turn that evidence into one adjustment for the next session rather than adding more work blindly.`;
}
