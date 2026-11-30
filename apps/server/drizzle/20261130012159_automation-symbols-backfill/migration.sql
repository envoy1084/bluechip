-- Automations saved before their trigger's stocks were kept: a price trigger's stock, a news trigger's stocks.
UPDATE "automations" SET "trigger_symbols" = CASE "trigger"->>'type'
  WHEN 'priceMove' THEN ARRAY["trigger"->'config'->>'symbol']
  WHEN 'priceCross' THEN ARRAY["trigger"->'config'->>'symbol']
  WHEN 'news' THEN ARRAY(SELECT jsonb_array_elements_text("trigger"->'config'->'symbols'))
  ELSE '{}'::text[]
END;
