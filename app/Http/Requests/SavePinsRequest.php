<?php

namespace App\Http\Requests;

use App\Transit\Region;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

final class SavePinsRequest extends FormRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        $regions = 'array:'.implode(',', array_keys(Region::all()));

        return [
            'pins' => ['present', $regions, 'max:20'],
            'pins.*' => ['array', 'list', 'max:50'],
            'pins.*.*' => ['string', 'max:100', 'regex:/^[A-Z0-9]{1,16}:[^,:]+$/D', 'distinct'],
            // Old phones send only pins. An empty targets object still requires a revision.
            'revision' => ['present_with:targets', 'string', 'max:50', 'regex:/^[0-9]+:[0-9]+$/D'],
            'targets' => ['present_with:revision', $regions, 'max:20'],
            'targets.*' => ['array', 'max:50'],
            'targets.*.*' => ['array:stopId,direction'],
            'targets.*.*.stopId' => ['required', 'string', 'max:100', 'regex:/^[A-Z0-9]{1,16}:[^,:]+$/D'],
            'targets.*.*.direction' => ['required', 'integer:strict', 'in:0,1'],
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            foreach ($this->input('targets', []) as $region => $targets) {
                foreach ($targets as $line => $target) {
                    if (! in_array($line, $this->input("pins.$region", []), true)
                        || explode(':', $line, 2)[0] !== explode(':', $target['stopId'], 2)[0]) {
                        $validator->errors()->add('targets', 'Each stop must belong to the agency of a pinned line.');
                    }
                }
            }
        }];
    }
}
