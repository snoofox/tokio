package models

import (
	"database/sql/driver"
	"fmt"
)

type JSONB []byte

func (j JSONB) Value() (driver.Value, error) {
	if len(j) == 0 {
		return nil, nil
	}
	return []byte(j), nil
}

func (j *JSONB) Scan(v any) error {
	if v == nil {
		*j = nil
		return nil
	}
	b, ok := v.([]byte)
	if !ok {
		return fmt.Errorf("bad jsonb scan")
	}
	*j = append((*j)[0:0], b...)
	return nil
}

func (j JSONB) MarshalJSON() ([]byte, error) {
	if len(j) == 0 {
		return []byte("null"), nil
	}
	return j, nil
}

func (j *JSONB) UnmarshalJSON(data []byte) error {
	if j == nil {
		return fmt.Errorf("nil jsonb")
	}
	*j = append((*j)[0:0], data...)
	return nil
}
