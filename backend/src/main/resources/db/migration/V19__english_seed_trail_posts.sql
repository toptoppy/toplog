-- Keep the seeded sample blog English-first.
-- Only rewrite the original V10 Thai seed posts so edited journal entries stay unchanged.

UPDATE post_variants
SET
    language_code = 'en',
    title = 'Columbia Trail Master 2022 – 50K',
    description = 'CTM 2022 - 50KM - My First Trail Running (DNF at KM 37 - Lesson in heat and pacing)',
    content_json = '{"type":"doc","content":[{"type":"heading","attrs":{"level":3},"content":[{"type":"text","text":"Race Journal: CTM 2022 – 50K (DNF)"}]},{"type":"paragraph","content":[{"type":"text","text":"Race Overview"}]},{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"Event:"},{"type":"text","text":" Columbia Trail Masters 2022 (CTM 2022) – Episode 1"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"Race date:"},{"type":"text","text":" 9 January 2022"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"Location:"},{"type":"text","text":" Wisdom Valley, Pattaya, Chonburi"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"Distance:"},{"type":"text","text":" 50 kilometres (stopped at kilometre 37 - DNF)"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"Start time:"},{"type":"text","text":" 05:00 AM"}]}]}]},{"type":"heading","attrs":{"level":3},"content":[{"type":"text","text":"Key Takeaways"}]},{"type":"orderedList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"Rest is essential:"},{"type":"text","text":" Sleeping less than 4 hours directly reduced endurance on a 50K ultra."}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","marks":[{"type":"bold"}],"text":"Heat management:"},{"type":"text","text":" The Pattaya sun was harsher than expected. The next race needs a heat plan and more frequent electrolytes."}]}]}]}]}',
    content_html = '<h3>Race Journal: CTM 2022 – 50K (DNF)</h3><h4>Race Overview</h4><ul><li><strong>Event:</strong> Columbia Trail Masters 2022 (CTM 2022) – Episode 1</li><li><strong>Race date:</strong> 9 January 2022</li><li><strong>Location:</strong> Wisdom Valley, Pattaya, Chonburi</li><li><strong>Distance:</strong> 50 kilometres (stopped at kilometre 37 - DNF)</li><li><strong>Start time:</strong> 05:00 AM</li></ul><hr/><h4>Pre-Race Status &amp; Gear</h4><ul><li><strong>Sleep:</strong> Only <strong>3-4 hours</strong> because of pre-race nerves</li><li><strong>Gear:</strong> Hoka Speedgoat 4, T8 Running Shorts</li></ul><hr/><h4>Race Note</h4><ul><li><strong>Course:</strong> Natural trail with mixed terrain, including hills, dirt, and sand that drained the legs</li><li><strong>Weather:</strong> Strong sun and heat all day, with little shade on the open sections</li></ul><hr/><h4>Result (The DNF Moment)</h4><ul><li><strong>Stopped at:</strong> <strong>kilometre 37</strong></li><li><strong>Reflections:</strong> Heat, fatigue, sun, and not enough resolve</li></ul><hr/><h4>Key Takeaways</h4><ol><li><strong>Rest is essential:</strong> Sleeping less than 4 hours directly reduced endurance on a 50K ultra. The next race needs a full night of sleep.</li><li><strong>Heat management:</strong> The Pattaya sun was harsher than expected. The next race needs a heat plan, more frequent electrolytes, a wet cap or buff, and a calmer early pace.</li></ol>'
WHERE id = 13
  AND post_id = 13
  AND language_code = 'th'
  AND slug = 'journal-entry'
  AND title = 'Columbia Trail Master 2022 – ระยะ 50K';

UPDATE post_variants
SET
    language_code = 'en',
    title = 'Kao Pratubchang Trail 2022',
    description = 'Kao Pratubchang Trail 2022 - 25K',
    content_json = '{"type":"doc","content":[{"type":"heading","attrs":{"level":3},"content":[{"type":"text","text":"Kao Pratubchang Trail 2022 - 25K"}]},{"type":"paragraph","content":[{"type":"text","text":"Trail notes from Khao Pratubchang in Ratchaburi: dirt track, earth banks, bamboo forest, and climbs that test the legs."}]}]}',
    content_html = '<h3>Kao Pratubchang Trail 2022 - 25K</h3><p>Trail notes from Khao Pratubchang in Ratchaburi: dirt track, earth banks, bamboo forest, and climbs that test the legs.</p>'
WHERE id = 14
  AND post_id = 14
  AND language_code = 'th'
  AND slug = 'journal-entry-1'
  AND title = 'KPT2022';

UPDATE post_variants
SET
    language_code = 'en',
    title = 'Columbia Trail Master 2022 – 50K',
    description = 'CTM 2022 - 50KM - My First Trail Running (DNF at KM 37 - Lesson in heat and pacing)',
    content_json = '{"type":"doc","content":[{"type":"heading","attrs":{"level":3},"content":[{"type":"text","text":"Race Journal: CTM 2022 – 50K (DNF)"}]},{"type":"paragraph","content":[{"type":"text","text":"Race Overview"}]}]}',
    content_html = '<h3>Race Journal: CTM 2022 – 50K (DNF)</h3><h4>Race Overview</h4><ul><li><strong>Event:</strong> Columbia Trail Masters 2022 (CTM 2022) – Episode 1</li><li><strong>Race date:</strong> 9 January 2022</li><li><strong>Location:</strong> Wisdom Valley, Pattaya, Chonburi</li><li><strong>Distance:</strong> 50 kilometres (stopped at kilometre 37 - DNF)</li><li><strong>Start time:</strong> 05:00 AM</li></ul><hr/><h4>Key Takeaways</h4><ol><li><strong>Rest is essential:</strong> Sleeping less than 4 hours directly reduced endurance on a 50K ultra.</li><li><strong>Heat management:</strong> The Pattaya sun was harsher than expected, so the next race needs a heat plan.</li></ol>'
WHERE id = 16
  AND post_id = 16
  AND language_code = 'th'
  AND slug = 'columbia-trail-master-2022-50k'
  AND title = 'Columbia Trail Master 2022 – ระยะ 50K';
